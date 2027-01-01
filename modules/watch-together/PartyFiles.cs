using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>
/// Videos from the host's own PC. Everyone's player asks a small server on their own PC, which only that PC can reach and whose address
/// nobody can guess. At the host it reads the file. At a guest it asks the party for the part that is needed (see "need" in ui/pc.js)
/// and keeps the last few in memory, never on disk. Only files the host picked are ever read.
/// A video sent from the host's phone is kept in a folder of its own only until it has been watched.
/// The page and its video answer only the player they were opened for: see "Key".
/// </summary>
public sealed class PartyFiles(Action<object> send, string? borrowed = null) : IDisposable
{
    public const int Block = 256 * 1024;
    const int Ahead = 6, Kept = 96;
    static readonly Dictionary<string, string> Types = new() { [".mp4"] = "video/mp4", [".m4v"] = "video/mp4", [".mov"] = "video/mp4", [".webm"] = "video/webm", [".mkv"] = "video/webm" };
    public static string Filter => string.Join(";", Types.Keys.Select(k => "*" + k));
    sealed class Entry
    {
        public required string Id, Title, Type; public required long Size; public string? Path; public bool Temp, Lock, Once;
        /// <summary>A cookie that the first visit to the page gets, once per opening. Without it the address is of no use, in another browser or a downloader.</summary>
        public readonly string Key = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        public readonly Dictionary<int, Part> Parts = []; public readonly CancellationTokenSource Over = new();
        public int Count => (int)((Size + Block - 1) / Block);
        public int Length(int i) => (int)Math.Min(Block, Size - (long)i * Block);
    }
    sealed class Part { public readonly TaskCompletionSource<byte[]> Here = new(TaskCreationOptions.RunContinuationsAsynchronously); public long Used; }
    readonly Dictionary<string, Entry> _all = [];
    readonly string _secret = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
    HttpListener? _server; int _port; long _clock;

    public static bool IsId(string? id) => id != null && Regex.IsMatch(id, "^[0-9a-f]{16}$");

    /// <summary>A file the host picked. Gives what the others may know of it: a name without its folder, and the size.</summary>
    public object Add(string path)
    {
        var f = new FileInfo(path);
        if (!Types.TryGetValue(f.Extension.ToLowerInvariant(), out var type)) throw new InvalidDataException(Say("That is not a video Foyer can play. MP4, WebM and MKV files work."));
        if (!f.Exists || f.Length == 0) throw new InvalidDataException(Say("That file is empty or not there any more."));
        lock (_all)
        {
            var e = _all.Values.FirstOrDefault(x => x.Path == f.FullName && x.Size == f.Length);
            if (e == null) { e = new() { Id = Convert.ToHexString(RandomNumberGenerator.GetBytes(8)).ToLowerInvariant(), Title = Path.GetFileNameWithoutExtension(f.Name), Type = type, Size = f.Length, Path = f.FullName }; _all[e.Id] = e; }
            return Told(e);
        }
    }
    static object Told(Entry e) => new { id = e.Id, title = e.Title, size = e.Size, temp = e.Temp };

    /* ---- a video from the host's phone, in pieces ---- */
    public const int Piece = 4 * 1024 * 1024;
    sealed class Sent { public required string Title, Type, Path; public required long Size; public long At; public readonly SemaphoreSlim One = new(1); }
    readonly Dictionary<string, Sent> _sent = [];
    /// <summary>Makes room for one. Gives its number.</summary>
    public string Expect(string name, long size)
    {
        if (borrowed == null) throw new InvalidOperationException();
        name = Path.GetFileName(new string([.. name.Where(c => !char.IsControl(c))]).Trim()); if (name.Length > 200) name = name[^200..];
        if (!Types.TryGetValue(Path.GetExtension(name).ToLowerInvariant(), out var type)) throw new InvalidDataException(Say("That is not a video Foyer can play. MP4, WebM and MKV files work."));
        if (size <= 0) throw new InvalidDataException(Say("That file is empty or not there any more."));
        Directory.CreateDirectory(borrowed);
        if (new DriveInfo(Path.GetPathRoot(Path.GetFullPath(borrowed))!).AvailableFreeSpace - size < 2L << 30) throw new InvalidDataException(Say("There is not enough free space on the PC for that video."));
        lock (_all)
        {
            if (_sent.Count >= 3) throw new InvalidDataException(Say("Other videos are still being sent."));
            var id = Convert.ToHexString(RandomNumberGenerator.GetBytes(8)).ToLowerInvariant();
            _sent[id] = new() { Title = Path.GetFileNameWithoutExtension(name) is { Length: > 0 } t ? t : Say("Video"), Type = type, Size = size, Path = Path.Combine(borrowed, id + ".video") }; return id;
        }
    }
    /// <summary>Takes the piece that starts at this place, and says how much is here. A phone that lost its connection goes on from there. Null when nothing is expected.</summary>
    public async Task<long?> Take(string id, long at, Stream from, CancellationToken gone = default)
    {
        Sent? s; lock (_all) _sent.TryGetValue(id, out s); if (s == null) return null;
        await s.One.WaitAsync(gone);
        try
        {
            lock (_all) if (!_sent.ContainsKey(id)) return null;
            if (at != s.At) return s.At;
            await using var f = new FileStream(s.Path, FileMode.OpenOrCreate, FileAccess.Write, FileShare.Delete, 1, FileOptions.Asynchronous); f.Position = at;
            var most = Math.Min(Piece, s.Size - at); var b = new byte[81920];
            for (int n; most > 0 && (n = await from.ReadAsync(b.AsMemory(0, (int)Math.Min(most, b.Length)), gone)) > 0; most -= n) { await f.WriteAsync(b.AsMemory(0, n), gone); s.At += n; }
            return s.At;
        }
        finally { s.One.Release(); }
    }
    /// <summary>All of it is here, so it can be played. Null when it is not.</summary>
    public object? Whole(string id)
    {
        lock (_all)
        {
            if (!_sent.TryGetValue(id, out var s) || s.At != s.Size) return null;
            _sent.Remove(id); return Told(_all[id] = new() { Id = id, Title = s.Title, Type = s.Type, Size = s.Size, Path = s.Path, Temp = true });
        }
    }
    /// <summary>It is not needed any more. Only what came from a phone is deleted; a file picked on this PC stays where it is.</summary>
    public void Forget(string id)
    {
        string? path = null;
        lock (_all) { if (_sent.Remove(id, out var s)) path = s.Path; else if (_all.TryGetValue(id, out var e) && e.Path != null) { _all.Remove(id); e.Over.Cancel(); if (e.Temp) path = e.Path; } }
        if (path != null) try { File.Delete(path); } catch (Exception x) when (x is IOException or UnauthorizedAccessException) { } // the next start deletes it
    }
    /// <summary>Deletes what phones sent, when Foyer starts and ends.</summary>
    public void Clear() { try { if (borrowed != null && Directory.Exists(borrowed)) foreach (var f in Directory.GetFiles(borrowed, "*.video")) File.Delete(f); } catch (Exception x) when (x is IOException or UnauthorizedAccessException) { Store.Log("party files: " + x.GetType().Name); } }

    /// <summary>A file at the host, as a guest hears of it.</summary>
    public bool Away(string id, string title, long size, bool locked = false)
    {
        if (!IsId(id) || size is <= 0 or > 1L << 40) return false;
        lock (_all)
        {
            if (_all.TryGetValue(id, out var had) && had.Path == null && had.Size == size && !had.Over.IsCancellationRequested) { had.Lock = locked; return true; }
            if (had?.Path != null) return false;
            _all[id] = new() { Id = id, Title = title, Size = size, Lock = locked, Type = "video/mp4" }; // the player looks at the data itself to see what it is
        }
        return true;
    }
    /// <summary>The party is over: nothing comes from the host any more.</summary>
    public void Leave() { lock (_all) foreach (var e in _all.Values.Where(e => e.Path == null).ToList()) { e.Over.Cancel(); _all.Remove(e.Id); } }

    /// <summary>One part of a file of this PC, for a guest, or null when there is no such thing.</summary>
    public async Task<byte[]?> Read(string id, int i)
    {
        Entry? e; lock (_all) _all.TryGetValue(id, out e);
        if (e?.Path == null || i < 0 || i >= e.Count) return null;
        try
        {
            await using var f = Open(e.Path); f.Position = (long)i * Block;
            var b = new byte[e.Length(i)]; await f.ReadExactlyAsync(b); return b;
        }
        catch (Exception x) when (x is IOException or UnauthorizedAccessException) { Store.Log("party file: " + x.GetType().Name); return null; }
    }
    static FileStream Open(string path) => new(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 1, FileOptions.Asynchronous);

    /// <summary>A part that came from the host. Only what was asked for, and only at its right length, is taken.</summary>
    public void Came(string id, int i, byte[] data)
    {
        lock (_all) if (_all.TryGetValue(id, out var e) && e.Path == null && e.Parts.TryGetValue(i, out var p) && data.Length == e.Length(i)) p.Here.TrySetResult(data);
    }
    Part Want(Entry e, int i)
    {
        bool ask = false; Part? p;
        lock (_all)
        {
            if (!e.Parts.TryGetValue(i, out p)) { e.Parts[i] = p = new(); ask = true; }
            p.Used = ++_clock;
            if (e.Parts.Count > Kept) foreach (var (k, _) in e.Parts.Where(x => x.Value.Here.Task.IsCompleted).OrderBy(x => x.Value.Used).Take(e.Parts.Count - Kept).ToList()) e.Parts.Remove(k);
        }
        if (ask) send(new { need = new { id = e.Id, i } });
        return p;
    }
    async Task<byte[]> Get(Entry e, int i, CancellationToken gone)
    {
        var p = Want(e, i);
        for (var n = 1; n < Ahead && i + n < e.Count; n++) Want(e, i + n);
        // Asked again if it does not come: the connection to the host may have been lost and found in between.
        for (var tries = 0; ; tries++)
        {
            try { return await p.Here.Task.WaitAsync(TimeSpan.FromSeconds(8), gone); }
            catch (TimeoutException) when (tries < 14) { send(new { need = new { id = e.Id, i } }); }
        }
    }

    /// <summary>The page that plays it, on this PC only.</summary>
    public string? Page(string id) { lock (_all) { if (!_all.TryGetValue(id, out var e)) return null; e.Once = true; } return Serving() ? $"http://127.0.0.1:{_port}/{_secret}/{id}" : null; }
    /// <summary>The page to look through it before deciding.</summary>
    public string? Look(string id, bool party) => Page(id) is { } p ? p + (party ? "/party" : "/look") : null;
    bool Serving()
    {
        if (_server != null) return true;
        for (var n = 0; n < 5; n++)
            try
            {
                var free = new TcpListener(IPAddress.Loopback, 0); free.Start(); _port = ((IPEndPoint)free.LocalEndpoint).Port; free.Stop();
                var s = new HttpListener { IgnoreWriteExceptions = true }; s.Prefixes.Add($"http://127.0.0.1:{_port}/{_secret}/"); s.Start(); _server = s; _ = Loop(s); return true;
            }
            catch (Exception e) when (e is HttpListenerException or SocketException) { Store.Log("party file server: " + e.Message); }
        return false;
    }
    async Task Loop(HttpListener s) { while (s.IsListening) { HttpListenerContext c; try { c = await s.GetContextAsync(); } catch { return; } _ = Task.Run(() => Serve(c)); } }
    async Task Serve(HttpListenerContext c)
    {
        var r = c.Response;
        try
        {
            var way = c.Request.Url!.AbsolutePath.Split('/'); Entry? e = null; // "", secret, id, and "video" for the file itself
            if (c.Request.HttpMethod is "GET" or "HEAD" && way.Length is 3 or 4 && way[1] == _secret && c.Request.Headers["Sec-Fetch-Site"] is null or "none" or "same-origin") lock (_all)
                if (_all.TryGetValue(way[2], out e) && c.Request.Cookies["v" + e.Id]?.Value != e.Key)
                {
                    if (e.Once && !(way.Length == 4 && way[3] == "video") && c.Request.HttpMethod == "GET") { e.Once = false; r.Headers["Set-Cookie"] = $"v{e.Id}={e.Key}; Path=/{_secret}/{e.Id}; HttpOnly; SameSite=Strict"; } else e = null;
                }
            r.Headers["Cache-Control"] = "no-store"; r.Headers["X-Content-Type-Options"] = "nosniff"; r.Headers["Referrer-Policy"] = "no-referrer"; r.Headers["Cross-Origin-Resource-Policy"] = "same-origin";
            if (e == null || way.Length == 4 && way[3] is not ("video" or "look" or "party")) r.StatusCode = 404;
            else if (way.Length == 3 || way[3] != "video")
            {
                var html = System.Text.Encoding.UTF8.GetBytes(way.Length == 3 ? Html(e) : Looking(e, way[3] == "party")); r.ContentType = "text/html; charset=utf-8"; r.ContentLength64 = html.Length;
                if (c.Request.HttpMethod == "GET") await r.OutputStream.WriteAsync(html);
            }
            else await Video(c, e);
        }
        catch (Exception x) when (x is IOException or HttpListenerException or OperationCanceledException or TimeoutException or UnauthorizedAccessException or ObjectDisposedException or InvalidOperationException) { } // the player went elsewhere in the film, or the party is over
        finally { try { r.Close(); } catch { try { r.Abort(); } catch { } } }
    }
    static async Task Copy(Stream from, Stream to, long left) { var b = new byte[81920]; for (int n; left > 0 && (n = await from.ReadAsync(b.AsMemory(0, (int)Math.Min(left, b.Length)))) > 0; left -= n) await to.WriteAsync(b.AsMemory(0, n)); }
    async Task Video(HttpListenerContext c, Entry e)
    {
        var r = c.Response; r.ContentType = e.Type; r.Headers["Accept-Ranges"] = "bytes"; r.SendChunked = false;
        if (Range(c.Request.Headers["Range"], e.Size) is not { } at) { r.StatusCode = 416; r.Headers["Content-Range"] = $"bytes */{e.Size}"; return; }
        if (c.Request.Headers["Range"] != null) { r.StatusCode = 206; r.Headers["Content-Range"] = $"bytes {at.From}-{at.To}/{e.Size}"; }
        r.ContentLength64 = at.To - at.From + 1; if (c.Request.HttpMethod == "HEAD") return;
        r.OutputStream.Flush();
        if (e.Path != null) { await using var f = Open(e.Path); f.Position = at.From; await Copy(f, r.OutputStream, at.To - at.From + 1); return; }
        for (var pos = at.From; pos <= at.To;)
        {
            int i = (int)(pos / Block), off = (int)(pos % Block); var b = await Get(e, i, e.Over.Token); var n = (int)Math.Min(b.Length - off, at.To - pos + 1);
            // In small pieces, so that it is noticed soon when the player has gone elsewhere.
            for (var k = 0; k < n; k += 32768) await r.OutputStream.WriteAsync(b.AsMemory(off + k, Math.Min(32768, n - k)), e.Over.Token);
            pos += n;
        }
    }
    /// <summary>The first and last byte asked for. Null when that is outside the file.</summary>
    internal static (long From, long To)? Range(string? asked, long size)
    {
        if (asked == null || Regex.Match(asked, @"^bytes=(\d{0,18})-(\d{0,18})$") is not { Success: true } m || m.Groups[1].Length + m.Groups[2].Length == 0) return (0, size - 1);
        if (m.Groups[1].Length == 0) { var last = long.Parse(m.Groups[2].Value); return last == 0 ? null : (Math.Max(0, size - last), size - 1); }
        var from = long.Parse(m.Groups[1].Value); var to = m.Groups[2].Length == 0 ? size - 1 : Math.Min(size - 1, long.Parse(m.Groups[2].Value));
        return from >= size || to < from ? null : (from, to);
    }
    static string Looking(Entry e, bool party)
    {
        string T(string s) => WebUtility.HtmlEncode(s); string J(string s) => System.Text.Json.JsonSerializer.Serialize(s); string C(string k) => Skins.Now.Colours[k];
        string once = Convert.ToHexString(RandomNumberGenerator.GetBytes(12)), size = e.Size >= 1 << 30 ? (e.Size / 1073741824.0).ToString("0.0") + " GB" : Math.Max(1, e.Size >> 20) + " MB",
            buttons = (party ? $"<button class=main data-do=play>{T(Say("Play for everyone"))}</button><button data-do=list>{T(Say("Add to Up next"))}</button>" : $"<button class=main data-do=play>{T(Say("Play"))}</button>") + $"<button data-do=other>{T(Say("Choose another"))}</button><button data-do=no>{T(Say("Cancel"))}</button>";
        return $$"""
            <!DOCTYPE html><html lang="{{T(Words.Code)}}"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; media-src 'self'; style-src 'nonce-{{once}}'; script-src 'nonce-{{once}}'"><title>{{T(e.Title)}}</title>
            <style nonce="{{once}}">*{box-sizing:border-box}html,body{margin:0;height:100%}body{display:grid;grid-template-rows:auto minmax(0,1fr) auto auto;gap:14px;padding:22px 24px;background:{{C("night")}};color:{{C("paper")}};font:16px/1.45 "Segoe UI",sans-serif}h1{margin:0;font-size:22px;line-height:1.25;overflow-wrap:anywhere}small{display:block;color:{{C("mist")}};font-size:15px;font-weight:400}video{width:100%;height:100%;background:#000;border-radius:10px}p{margin:0}p:empty{display:none}div{display:flex;flex-wrap:wrap;gap:10px}button{font:600 16px "Segoe UI",sans-serif;padding:10px 20px;border:0;border-radius:10px;background:{{C("velvet")}};color:{{C("paper")}};cursor:pointer}.main{background:{{C("bulb")}};color:{{C("night")}}}[data-do=no]{margin-left:auto}:focus-visible{outline:2px solid {{C("paper")}};outline-offset:2px}</style>
            <h1>{{T(e.Title)}}<small>{{T(size)}}</small></h1><video src="video" controls preload="auto"></video><p role="alert"></p><div>{{buttons}}</div>
            <script nonce="{{once}}">const v=document.querySelector('video'),p=document.querySelector('p'),s=document.querySelector('small');v.src=location.pathname.replace(/[^/]+$/,'video');
            v.onloadedmetadata=()=>{const d=Math.round(v.duration)||0,n=x=>String(x).padStart(2,'0');s.textContent+=', '+(d>=3600?Math.floor(d/3600)+':'+n(Math.floor(d/60)%60):Math.floor(d/60))+':'+n(d%60);if(!v.videoWidth)p.textContent={{J(Say("Only the sound of this video can be played here. MP4 files with H.264 picture work everywhere."))}}};
            v.onerror=()=>{p.textContent={{J(Say("This PC cannot play this kind of video. MP4 files with H.264 picture and AAC sound work everywhere."))}};for(const b of document.querySelectorAll('[data-do=play],[data-do=list]'))b.disabled=b.hidden=true};
            const say=x=>{v.pause();chrome.webview.postMessage(x)};for(const b of document.querySelectorAll('button'))b.onclick=()=>say(b.dataset.do);addEventListener('keydown',e=>{if(e.key==='Escape')say('no')});document.querySelector('.main').focus()</script>
            """;
    }
    static string Html(Entry e)
    {
        string T(string s) => WebUtility.HtmlEncode(s); string J(string s) => System.Text.Json.JsonSerializer.Serialize(s);
        string once = Convert.ToHexString(RandomNumberGenerator.GetBytes(12))
            , cannot = J(Say("This PC cannot play this kind of video. MP4 files with H.264 picture and AAC sound work everywhere.")), stopped = J(Say("The video stopped coming. Ask the host to start it again."));
        return $$"""
            <!DOCTYPE html><html lang="{{T(Words.Code)}}"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; media-src 'self'; style-src 'nonce-{{once}}'; script-src 'nonce-{{once}}'"><title>{{T(e.Title)}}</title>
            <style nonce="{{once}}">html,body{margin:0;height:100%;background:#000;color:#f4efe4;font:18px/1.5 "Segoe UI",sans-serif}video{width:100%;height:100%;display:block}p{position:fixed;inset:0;margin:auto;width:min(34em,80%);height:fit-content;text-align:center}[hidden]{display:none}</style>
            <video src="{{e.Id}}/video" controls autoplay{{(e.Lock ? " controlslist=\"nodownload noremoteplayback\" disablepictureinpicture disableremoteplayback" : "")}}></video><p role="alert" hidden></p>
            <script nonce="{{once}}">const v=document.querySelector('video'),p=document.querySelector('p');{{(e.Lock ? "addEventListener('contextmenu',e=>e.preventDefault());" : "")}}v.onerror=()=>{v.hidden=true;p.hidden=false;p.textContent=v.error&&v.error.code===4||v.error&&v.error.code===3?{{cannot}}:{{stopped}} };</script>
            """;
    }
    public void Dispose() { Leave(); try { _server?.Close(); } catch { } _server = null; Clear(); }
}
