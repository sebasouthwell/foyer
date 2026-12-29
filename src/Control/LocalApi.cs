using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
namespace Foyer;

/// <summary>
/// Loopback-only HTTP control. Every call needs the token in a header, which also stops web pages from using it:
/// a page cannot send that header cross-origin without a CORS approval this server never gives.
/// </summary>
public sealed class LocalApi(Func<string, string, JsonObject, string?, Task<(int, object)>> handle) : IDisposable
{
    HttpListener? _l;
    byte[] _token = [];
    public string? Error { get; private set; }

    public void Start(int port, string token)
    {
        Stop();
        _token = Encoding.UTF8.GetBytes(token);
        Error = null;
        try
        {
            var l = new HttpListener();
            l.Prefixes.Add($"http://127.0.0.1:{port}/");
            l.Start();
            _l = l;
            _ = Loop(l);
        }
        catch (Exception e) { Error = $"Port {port} is not available ({e.Message.Trim()})"; Store.Log("API: " + e.Message); }
    }

    public void Stop() { try { _l?.Close(); } catch { } _l = null; }
    public void Dispose() => Stop();

    async Task Loop(HttpListener l)
    {
        while (l.IsListening)
        {
            HttpListenerContext c;
            try { c = await l.GetContextAsync(); } catch { return; }
            _ = Serve(c);
        }
    }

    async Task Serve(HttpListenerContext c)
    {
        int code; object body;
        try
        {
            var given = c.Request.Headers["X-Foyer-Token"] ?? "";
            if (c.Request.Headers["Authorization"] is { } a && a.StartsWith("Bearer ")) given = a[7..];
            if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(given), _token))
                (code, body) = (401, new { error = "Send the token from Foyer's settings in the X-Foyer-Token header." });
            else if (c.Request.ContentLength64 > 65536)
                (code, body) = (413, new { error = "Request too large." });
            else
            {
                var json = new JsonObject();
                if (c.Request.HasEntityBody)
                {
                    using var r = new StreamReader(c.Request.InputStream, Encoding.UTF8);
                    var buf = new char[65536];
                    var text = new string(buf, 0, await r.ReadBlockAsync(buf));
                    if (text.Trim().Length > 0) json = JsonNode.Parse(text) as JsonObject ?? throw new JsonException();
                }
                (code, body) = await handle(c.Request.HttpMethod, c.Request.Url!.AbsolutePath.TrimEnd('/'), json, c.Request.QueryString["q"]);
            }
        }
        catch (JsonException) { (code, body) = (400, new { error = "The body must be a JSON object." }); }
        catch (Exception e) when (e is InvalidOperationException or FormatException) { (code, body) = (400, new { error = "A value has the wrong type." }); }
        catch (Exception e) { Store.Log("API: " + e); (code, body) = (500, new { error = e.Message }); }
        try
        {
            var bytes = JsonSerializer.SerializeToUtf8Bytes(body, Store.Json);
            c.Response.StatusCode = code;
            c.Response.ContentType = "application/json; charset=utf-8";
            await c.Response.OutputStream.WriteAsync(bytes);
            c.Response.Close();
        }
        catch { }
    }
}
