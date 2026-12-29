using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Win32.SafeHandles;
namespace Foyer;

[Flags]
public enum Pad { None = 0, Up = 1, Down = 2, Left = 4, Right = 8, A = 16, B = 32, X = 64, Y = 128, LB = 256, RB = 512, LT = 1024, RT = 2048, View = 4096, Menu = 8192, L3 = 16384, R3 = 32768 }

/// <summary>What a controller's buttons and sticks are doing. Sticks run from -1 to 1, up being positive.</summary>
public readonly record struct PadState(Pad Buttons, double Lx, double Ly, double Rx, double Ry)
{
    static double Far(double a, double b) => Math.Abs(a) >= Math.Abs(b) ? a : b;
    /// <summary>Two as one. Some programs show one controller to Windows twice, and a press must still count once.</summary>
    public PadState With(PadState o) => new(Buttons | o.Buttons, Far(Lx, o.Lx), Far(Ly, o.Ly), Far(Rx, o.Rx), Far(Ry, o.Ry));
}

/// <summary>
/// Game controllers: Xbox and compatible ones through Windows' XInput, and PlayStation ones read directly. They are read only
/// while Foyer's window is in front, so nothing pressed in a game or another program reaches Foyer.
/// </summary>
public sealed class Controllers : IDisposable
{
    public sealed record Known(string Name, string Kind); // kind: xbox or playstation, for the signs on the buttons
    /// <summary>A press, or a direction still held. Raised on a thread of its own, as are the others.</summary>
    public event Action<Pad, bool>? Pressed;
    public event Action<IReadOnlyList<Known>>? Changed;
    public event Action<int, int>? Pointed; // the right stick, in pixels
    readonly Func<bool> _inFront;
    readonly Thread _thread;
    volatile bool _stop;
    volatile bool _on = true;
    public bool On { get => _on; set => _on = value; }

    public Controllers(Func<bool> inFront)
    {
        _inFront = inFront;
        _thread = new Thread(Run) { IsBackground = true, Name = "controllers" };
        _thread.Start();
    }
    public void Dispose() => _stop = true;

    // ---- the loop -------------------------------------------------------------------------------------------

    static readonly string? Test = Environment.GetEnvironmentVariable("FOYER_PAD"); // a file that stands in for a controller, when testing
    readonly PlayStation _playStation = new();
    readonly bool[] _there = new bool[4];
    Known[] _known = [];
    void Run()
    {
        var steps = new PadSteps(); long looked = -10000, before = Environment.TickCount64; double restX = 0, restY = 0; long pushed = 0; var pointing = false;
        while (!_stop)
        {
            try
            {
                var (test, front) = Test == null ? (null, _inFront()) : ReadTest();
                if (!_on || !front)
                {
                    steps.Rest(); _playStation.Close(); looked = -10000; Thread.Sleep(Test == null ? 200 : 15);
                    before = Environment.TickCount64; if (!_on) Tell([]); continue;
                }
                var now = Environment.TickCount64;
                // Asking about controllers that are not there is slow, so that is done only now and then.
                var look = now - looked > 2000; if (look) looked = now;
                var state = test?.State ?? default; var all = new List<Known>(); if (test != null) all.Add(test.Value.Known);
                if (Test == null)
                {
                    for (uint i = 0; i < 4; i++)
                        if ((_there[i] || look) && (_there[i] = XInput.Read(i, out var s))) { state = state.With(s); all.Add(new("Xbox controller", "xbox")); }
                    if (look) _playStation.Look();
                    foreach (var (s, name) in _playStation.Read()) { state = state.With(s); all.Add(new(name, "playstation")); }
                }
                Tell([.. all]);
                foreach (var (button, held) in steps.Next(state, now)) Pressed?.Invoke(button, held);
                // The right stick is a mouse: gentle near the middle, quick at the edge.
                double dt = Math.Min(50, now - before) / 1000.0, size = Math.Min(1, Math.Sqrt(state.Rx * state.Rx + state.Ry * state.Ry));
                // It has to be pushed on purpose, for a moment, before it counts: worn sticks rest off centre, and a thumb brushes it on the way to A.
                if (size < .18) (pushed, pointing) = (0, false);
                else if (!pointing) { if (size < .35) pushed = 0; else if (pushed == 0) pushed = now; else pointing = now - pushed >= 90; }
                if (pointing)
                {
                    var speed = Math.Pow((size - .18) / .82, 2.2) * 1700 * dt / size;
                    restX += state.Rx * speed; restY -= state.Ry * speed;
                    int x = (int)restX, y = (int)restY; restX -= x; restY -= y;
                    if (x != 0 || y != 0) Pointed?.Invoke(x, y);
                }
                before = now;
                Thread.Sleep(all.Count == 0 ? 200 : 8);
            }
            catch (Exception e) { Store.Log("controller: " + e.Message); Thread.Sleep(2000); }
        }
        _playStation.Close();
    }
    void Tell(Known[] now) { if (now.SequenceEqual(_known)) return; _known = now; Changed?.Invoke(now); }
    public IReadOnlyList<Known> Now => _known;

    static ((PadState State, Known Known)?, bool) _lastTest = (null, true);
    static ((PadState State, Known Known)?, bool) ReadTest() => _lastTest = ReadTestFile();
    static ((PadState State, Known Known)?, bool) ReadTestFile()
    {
        try
        {
            var j = JsonDocument.Parse(File.ReadAllText(Test!)).RootElement;
            double N(string k) => j.TryGetProperty(k, out var v) ? v.GetDouble() : 0;
            var front = !j.TryGetProperty("front", out var f) || f.GetBoolean();
            if (j.TryGetProperty("none", out _)) return (null, front);
            // A report as a PlayStation controller sends it goes through the same reading as a real one.
            if (j.TryGetProperty("report", out var r))
                return ((PlayStation.Understand(Convert.FromHexString(r.GetString()!), j.GetProperty("pid").GetInt32(), j.GetProperty("bluetooth").GetBoolean()) ?? default, new("DualSense", "playstation")), front);
            return ((new(Enum.Parse<Pad>(j.TryGetProperty("buttons", out var b) && b.GetString() is { Length: > 0 } s ? s : "None"), N("lx"), N("ly"), N("rx"), N("ry")), new("Xbox controller", "xbox")), front);
        }
        catch (Exception e) when (e is IOException or JsonException) { Thread.Sleep(3); return _lastTest; }
    }

    // ---- Xbox -----------------------------------------------------------------------------------------------

    static class XInput
    {
        [StructLayout(LayoutKind.Sequential)] struct Gamepad { public ushort Buttons; public byte Lt, Rt; public short Lx, Ly, Rx, Ry; }
        [StructLayout(LayoutKind.Sequential)] struct State { public uint Packet; public Gamepad Pad; }
        [StructLayout(LayoutKind.Sequential)] struct Capabilities { public byte Type, SubType; public ushort Flags; public Gamepad Pad; public ushort LeftMotor, RightMotor; }
        [DllImport("xinput1_4.dll")] static extern uint XInputGetState(uint index, out State state);
        [DllImport("xinput1_4.dll")] static extern uint XInputGetCapabilities(uint index, uint flags, out Capabilities caps);
        static readonly bool[] Usable = new bool[4], Asked = new bool[4];

        public static bool Read(uint i, out PadState s)
        {
            s = default;
            if (XInputGetState(i, out var x) != 0) { Asked[i] = false; return false; }
            // Steering wheels, flight sticks, guitars and drums use the same system, and rest with pedals or buttons down.
            if (!Asked[i]) { Asked[i] = true; Usable[i] = XInputGetCapabilities(i, 0, out var c) != 0 || c.SubType is 0 or 1 or 3 or 0x13; }
            if (!Usable[i]) return false;
            var p = x.Pad; var b = Pad.None;
            foreach (var (bit, pad) in new[] { (1, Pad.Up), (2, Pad.Down), (4, Pad.Left), (8, Pad.Right), (0x10, Pad.Menu), (0x20, Pad.View), (0x40, Pad.L3), (0x80, Pad.R3), (0x100, Pad.LB), (0x200, Pad.RB), (0x1000, Pad.A), (0x2000, Pad.B), (0x4000, Pad.X), (0x8000, Pad.Y) })
                if ((p.Buttons & bit) != 0) b |= pad;
            if (p.Lt > 100) b |= Pad.LT; if (p.Rt > 100) b |= Pad.RT;
            s = new(b, p.Lx / 32768.0, p.Ly / 32768.0, p.Rx / 32768.0, p.Ry / 32768.0);
            return true;
        }
    }

    // ---- PlayStation ----------------------------------------------------------------------------------------

    /// <summary>DualShock 4 and DualSense, by cable or Bluetooth. Windows sees them only as unnamed input devices, so their reports are read here.</summary>
    public sealed class PlayStation
    {
        static readonly Dictionary<int, string> Models = new() { [0x05C4] = "DualShock 4", [0x09CC] = "DualShock 4", [0x0BA0] = "DualShock 4", [0x0CE6] = "DualSense", [0x0DF2] = "DualSense Edge" };
        sealed class Device { public required string Path, Name; public required FileStream Stream; public PadState State; public volatile bool Gone; }
        readonly List<Device> _open = [];

        [StructLayout(LayoutKind.Sequential)] struct Listed { public IntPtr Handle; public uint Type; }
        [DllImport("user32.dll")] static extern uint GetRawInputDeviceList([Out] Listed[]? list, ref uint count, uint size);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern uint GetRawInputDeviceInfoW(IntPtr device, uint what, StringBuilder? data, ref uint size);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern SafeFileHandle CreateFileW(string name, uint access, uint share, IntPtr security, uint how, uint flags, IntPtr template);

        public void Look()
        {
            foreach (var d in _open.Where(d => d.Gone).ToList()) { d.Stream.Dispose(); _open.Remove(d); }
            uint n = 0, size = (uint)Marshal.SizeOf<Listed>();
            if (GetRawInputDeviceList(null, ref n, size) != 0 || n == 0) return;
            var list = new Listed[n]; if ((n = GetRawInputDeviceList(list, ref n, size)) == uint.MaxValue) return;
            foreach (var l in list.Take((int)n).Where(l => l.Type == 2))
            {
                uint chars = 0; GetRawInputDeviceInfoW(l.Handle, 0x20000007, null, ref chars); if (chars is 0 or > 2000) continue;
                var text = new StringBuilder((int)chars + 1); if (GetRawInputDeviceInfoW(l.Handle, 0x20000007, text, ref chars) == uint.MaxValue) continue;
                var path = text.ToString();
                var m = Regex.Match(path, "VID(_|&0002)054C_PID(_|&)([0-9A-F]{4})", RegexOptions.IgnoreCase);
                if (!m.Success || !Models.TryGetValue(Convert.ToInt32(m.Groups[3].Value, 16), out var name) || _open.Any(d => d.Path == path)) continue;
                var h = CreateFileW(path, 0x80000000, 3, IntPtr.Zero, 3, 0x40000000, IntPtr.Zero); // to read, shared with everyone else
                if (h.IsInvalid) continue;
                var device = new Device { Path = path, Name = name, Stream = new FileStream(h, FileAccess.Read, 0, true) };
                _open.Add(device); _ = Listen(device, Convert.ToInt32(m.Groups[3].Value, 16), m.Groups[1].Value != "_");
            }
        }
        static async Task Listen(Device d, int pid, bool bluetooth)
        {
            var report = new byte[1024];
            try { while (true) { var n = await d.Stream.ReadAsync(report); if (n == 0) break; if (Understand(report.AsSpan(0, n), pid, bluetooth) is { } s) d.State = s; } }
            catch (Exception e) when (e is IOException or ObjectDisposedException or OperationCanceledException or UnauthorizedAccessException) { }
            d.State = default; d.Gone = true;
        }
        public IEnumerable<(PadState, string)> Read() => _open.Where(d => !d.Gone).Select(d => (d.State, d.Name)).ToList();
        public void Close() { foreach (var d in _open) d.Stream.Dispose(); _open.Clear(); }

        /// <summary>One report. Where things are depends on the model, on the connection, and on whether a game has asked for full reports.</summary>
        public static PadState? Understand(ReadOnlySpan<byte> r, int pid, bool bluetooth)
        {
            if (r.Length < 8) return null;
            var sense = pid is 0x0CE6 or 0x0DF2;
            var (sticks, buttons) = r[0] switch { 0x01 when sense && !bluetooth => (1, 8), 0x01 => (1, 5), 0x11 when !sense => (3, 7), 0x31 when sense => (2, 9), _ => (0, 0) };
            if (sticks == 0 || r.Length < buttons + 2) return null;
            int one = r[buttons], two = r[buttons + 1]; var b = Pad.None;
            b |= (one & 15) switch { 0 => Pad.Up, 1 => Pad.Up | Pad.Right, 2 => Pad.Right, 3 => Pad.Right | Pad.Down, 4 => Pad.Down, 5 => Pad.Down | Pad.Left, 6 => Pad.Left, 7 => Pad.Left | Pad.Up, _ => Pad.None };
            foreach (var (bit, pad) in new[] { (0x10, Pad.X), (0x20, Pad.A), (0x40, Pad.B), (0x80, Pad.Y) }) if ((one & bit) != 0) b |= pad;
            foreach (var (bit, pad) in new[] { (1, Pad.LB), (2, Pad.RB), (4, Pad.LT), (8, Pad.RT), (0x10, Pad.View), (0x20, Pad.Menu), (0x40, Pad.L3), (0x80, Pad.R3) }) if ((two & bit) != 0) b |= pad;
            static double Axis(byte v) => Math.Clamp((v - 128) / 127.0, -1, 1);
            return new(b, Axis(r[sticks]), -Axis(r[sticks + 1]), Axis(r[sticks + 2]), -Axis(r[sticks + 3]));
        }
    }
}

/// <summary>Turns what a controller is doing into presses: once for a button, and again and again for a direction held down.</summary>
public sealed class PadSteps
{
    const Pad Ways = Pad.Up | Pad.Down | Pad.Left | Pad.Right;
    const int First = 380, Then = 110;
    Pad _down, _ignore = (Pad)(-1), _stick, _way; long _next;

    /// <summary>Foyer went behind something. Whatever is down when it comes back was meant for the other program.</summary>
    public void Rest() { _down = _stick = _way = Pad.None; _ignore = (Pad)(-1); }

    public List<(Pad, bool Held)> Next(PadState s, long now)
    {
        // The left stick is four more buttons. It lets go a little later than it takes hold, so that it does not flutter.
        double x = s.Lx, y = s.Ly, far = Math.Max(Math.Abs(x), Math.Abs(y));
        if (far < .4) _stick = Pad.None;
        else if (far > .55) _stick = Math.Abs(x) > Math.Abs(y) * (_stick is Pad.Left or Pad.Right ? .8 : 1.25) ? x > 0 ? Pad.Right : Pad.Left : y > 0 ? Pad.Up : Pad.Down;
        var all = s.Buttons | _stick;
        _ignore &= all; all &= ~_ignore;
        var fresh = all & ~_down; _down = all;
        var result = new List<(Pad, bool)>();
        foreach (var p in Enum.GetValues<Pad>()) if (p != Pad.None && (fresh & p) != 0) { result.Add((p, false)); if ((p & Ways) != 0) { _way = p; _next = now + First; } }
        if ((all & _way) == 0) _way = Pad.None;
        else if (now >= _next && result.Count == 0) { result.Add((_way, true)); _next = now + Then; }
        return result;
    }
}
