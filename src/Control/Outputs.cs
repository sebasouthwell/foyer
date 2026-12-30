using System.Runtime.InteropServices;
using System.Text;
namespace Foyer;

/// <summary>The PC's screens and sound outputs, and sending only Foyer's sound to one of them.</summary>
public static class Outputs
{
    public record Screen(string Id, string Name, int X, int Y, int Width, int Height, bool Main);
    public record Sound(string Id, string Name);

    // ---- screens ---------------------------------------------------------------------------------------------
    delegate bool MonitorProc(IntPtr m, IntPtr dc, IntPtr rect, IntPtr data);
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct MonitorInfo { public int Size; public Rect All, Work; public int Flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Device; }
    [DllImport("user32.dll")] static extern bool EnumDisplayMonitors(IntPtr dc, IntPtr clip, MonitorProc f, IntPtr data);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr m, ref MonitorInfo i);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
    [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags, out int paths, out int modes);
    [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags, ref int paths, byte[] path, ref int modes, byte[] mode, IntPtr topology);
    [DllImport("user32.dll")] static extern int DisplayConfigGetDeviceInfo(byte[] packet);

    static MonitorInfo Info(IntPtr m) { var i = new MonitorInfo { Size = Marshal.SizeOf<MonitorInfo>() }; GetMonitorInfo(m, ref i); return i; }
    public static string ScreenOf(IntPtr window) => Info(MonitorFromWindow(window, 2)).Device;

    public static List<Screen> Screens()
    {
        var names = Names();
        var found = new List<MonitorInfo>();
        EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (m, _, _, _) => { found.Add(Info(m)); return true; }, IntPtr.Zero);
        found = [.. found.OrderBy(i => i.All.L).ThenBy(i => i.All.T)];
        string Name(MonitorInfo i) => names.TryGetValue(i.Device, out var n) && n != "" ? n : Say("Screen");
        return found.Select(i =>
        {
            // Two of the same model are told apart by their place on the desk.
            var same = found.Where(x => Name(x) == Name(i)).ToList(); var at = same.FindIndex(x => x.Device == i.Device);
            var name = same.Count == 1 ? Name(i) : same.Count == 2 && same[0].All.L != same[1].All.L ? at == 0 ? Say($"{Name(i)}, left") : Say($"{Name(i)}, right") : $"{Name(i)}, {at + 1}";
            return new Screen(i.Device, name, i.Work.L, i.Work.T, i.Work.R - i.Work.L, i.Work.B - i.Work.T, (i.Flags & 1) != 0);
        }).ToList();
    }

    /// <summary>Windows' own names ("\\.\DISPLAY3") to the names the screens give themselves.</summary>
    static Dictionary<string, string> Names()
    {
        var d = new Dictionary<string, string>();
        const int Path = 72, Mode = 64;
        if (GetDisplayConfigBufferSizes(2, out var np, out var nm) != 0) return d;
        var paths = new byte[np * Path];
        if (QueryDisplayConfig(2, ref np, paths, ref nm, new byte[nm * Mode], IntPtr.Zero) != 0) return d;
        for (var k = 0; k < np; k++)
        {
            string? Ask(int type, int size, int from, int at, int chars)
            {
                var p = new byte[size];
                BitConverter.GetBytes(type).CopyTo(p, 0); BitConverter.GetBytes(size).CopyTo(p, 4);
                Array.Copy(paths, k * Path + from, p, 8, 12); // adapter and id
                return DisplayConfigGetDeviceInfo(p) == 0 ? Encoding.Unicode.GetString(p, at, chars * 2).Split('\0')[0] : null;
            }
            if (Ask(1, 84, 0, 20, 32) is { } device && Ask(2, 420, 20, 36, 64) is { } name) d[device] = name.Trim();
        }
        return d;
    }

    // ---- sound -----------------------------------------------------------------------------------------------
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerator { }
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IEnumerator { [PreserveSig] int EnumAudioEndpoints(int flow, int state, out ICollection c); [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IDevice d); }
    [ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ICollection { [PreserveSig] int GetCount(out int n); [PreserveSig] int Item(int i, out IDevice d); }
    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IDevice { [PreserveSig] int Activate(ref Guid id, int ctx, IntPtr p, out IntPtr o); [PreserveSig] int OpenPropertyStore(int mode, out IProperties p); [PreserveSig] int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id); }
    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IProperties { [PreserveSig] int GetCount(out int n); [PreserveSig] int GetAt(int i, out Key k); [PreserveSig] int GetValue(ref Key k, out Value v); }
    [StructLayout(LayoutKind.Sequential)] struct Key { public Guid Set; public int Id; }
    [StructLayout(LayoutKind.Sequential)] struct Value { public ushort Type, A, B, C; public IntPtr P, Q; }
    [DllImport("ole32.dll")] static extern int PropVariantClear(ref Value v);

    static Sound? Read(IDevice d)
    {
        if (d.GetId(out var id) != 0 || d.OpenPropertyStore(0, out var p) != 0) return null;
        var key = new Key { Set = new("a45c254e-df1c-4efd-8020-67d146a850e0"), Id = 14 };
        if (p.GetValue(ref key, out var v) != 0) return null;
        var name = v.Type == 31 ? Marshal.PtrToStringUni(v.P) : null; PropVariantClear(ref v);
        return new(id, name ?? Say("Sound output"));
    }
    public static List<Sound> Sounds()
    {
        var list = new List<Sound>();
        if (((IEnumerator)new Enumerator()).EnumAudioEndpoints(0, 1, out var c) != 0 || c.GetCount(out var n) != 0) return list;
        for (var i = 0; i < n; i++) if (c.Item(i, out var d) == 0 && Read(d) is { } s) list.Add(s);
        return list;
    }
    public static Sound? Usual() => ((IEnumerator)new Enumerator()).GetDefaultAudioEndpoint(0, 1, out var d) == 0 ? Read(d) : null;
    /// <summary>The sound output that belongs to a screen, such as a television's own speakers.</summary>
    public static Sound? Of(Screen s, List<Sound> sounds) => sounds.Find(x => x.Name.StartsWith(s.Name + " (", StringComparison.OrdinalIgnoreCase));

    // The setting behind Windows' own "Volume mixer" page. It has no public interface, so a failure only means that the
    // sound stays where it was. Windows keeps the choice by program, hence the clearing when Foyer closes.
    [DllImport("combase.dll")] static extern int RoGetActivationFactory(IntPtr name, ref Guid id, out IntPtr factory);
    [DllImport("combase.dll", CharSet = CharSet.Unicode)] static extern int WindowsCreateString(string s, int length, out IntPtr h);
    [DllImport("combase.dll")] static extern int WindowsDeleteString(IntPtr h);
    [DllImport("combase.dll")] static extern IntPtr WindowsGetStringRawBuffer(IntPtr h, out int length);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int SetFn(IntPtr self, uint pid, int flow, int role, IntPtr device);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)] delegate int GetFn(IntPtr self, uint pid, int flow, int role, out IntPtr device);
    static T Method<T>(IntPtr o, int slot) => Marshal.GetDelegateForFunctionPointer<T>(Marshal.ReadIntPtr(Marshal.ReadIntPtr(o), slot * IntPtr.Size));
    static IntPtr Policy()
    {
        const string name = "Windows.Media.Internal.AudioPolicyConfig";
        var id = new Guid(Environment.OSVersion.Version.Build >= 21390 ? "ab3d4648-e242-459f-b02f-541c70306324" : "2a59116d-6c4f-45e0-a74f-707e3fef9258");
        Marshal.ThrowExceptionForHR(WindowsCreateString(name, name.Length, out var h));
        try { Marshal.ThrowExceptionForHR(RoGetActivationFactory(h, ref id, out var f)); return f; } finally { WindowsDeleteString(h); }
    }

    [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(uint what, uint pid);
    [DllImport("kernel32.dll", EntryPoint = "Process32FirstW", CharSet = CharSet.Unicode)] static extern bool FirstProcess(IntPtr all, ref ProcessEntry e);
    [DllImport("kernel32.dll", EntryPoint = "Process32NextW", CharSet = CharSet.Unicode)] static extern bool NextProcess(IntPtr all, ref ProcessEntry e);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct ProcessEntry { public int Size; public uint Usage; public int Id; public IntPtr Heap; public uint Module, Threads; public int Parent, Priority; public uint Flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Name; }
    /// <summary>The programs in which Windows plays protected video for these processes (mfpmp.exe).</summary>
    public static List<int> Helpers(ICollection<int> parents)
    {
        var found = new List<int>(); var all = CreateToolhelp32Snapshot(2, 0); if (all == new IntPtr(-1)) return found;
        try
        {
            var e = new ProcessEntry { Size = Marshal.SizeOf<ProcessEntry>() };
            for (var more = FirstProcess(all, ref e); more; more = NextProcess(all, ref e))
                if (e.Name.Equals("mfpmp.exe", StringComparison.OrdinalIgnoreCase) && parents.Contains(e.Parent)) found.Add(e.Id);
        }
        finally { CloseHandle(all); }
        return found;
    }

    /// <summary>Sends the sound of these processes to a device, or with null back to wherever Windows sends sound.</summary>
    public static bool Send(IEnumerable<int> processes, string? device)
    {
        try
        {
            var policy = Policy(); var h = IntPtr.Zero; var good = false; var last = 0;
            try
            {
                if (device != null) { var full = $@"\\?\SWD#MMDEVAPI#{device}#{{e6327cad-dcec-4949-ae8a-991e976a79d2}}"; Marshal.ThrowExceptionForHR(WindowsCreateString(full, full.Length, out h)); }
                var set = Method<SetFn>(policy, 25);
                // Windows refuses the processes that never make a sound, so one acceptance is enough.
                foreach (var pid in processes) foreach (var role in new[] { 0, 1 })
                {
                    var hr = set(policy, (uint)pid, 0, role, h);
                    if (hr == 0) good = true; else last = hr;
                }
                if (!good) Store.Log($"sound output: 0x{last:X8}");
            }
            finally { if (h != IntPtr.Zero) WindowsDeleteString(h); Marshal.Release(policy); }
            return good;
        }
        catch (Exception e) { Store.Log("sound output: " + e.Message); return false; }
    }
}
