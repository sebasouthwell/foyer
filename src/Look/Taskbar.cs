using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
namespace Foyer;

/// <summary>
/// Gives the window a taskbar identity of its own. Without one, Windows takes the icon and name from the Start menu shortcut
/// it first saw, and shows a blank page once a skin has renamed that. With one, it shows the window's own icon.
/// </summary>
public static class Taskbar
{
    [StructLayout(LayoutKind.Sequential, Pack = 4)] struct Key { public Guid Set; public uint Id; }
    [StructLayout(LayoutKind.Sequential)] struct Value { public ushort Type; public ushort A, B, C; public IntPtr Text, More; }
    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore { void GetCount(out uint n); void GetAt(uint i, out Key k); void GetValue(ref Key k, out Value v); void SetValue(ref Key k, ref Value v); void Commit(); }
    [DllImport("shell32.dll")] static extern int SHGetPropertyStoreForWindow(IntPtr window, ref Guid iid, out IPropertyStore store);

    public static void Identify(IntPtr window)
    {
        if (window == IntPtr.Zero) return;
        try
        {
            var iid = typeof(IPropertyStore).GUID;
            Marshal.ThrowExceptionForHR(SHGetPropertyStoreForWindow(window, ref iid, out var store));
            void Set(uint id, string text)
            {
                var k = new Key { Set = new("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"), Id = id };
                var v = new Value { Type = 31, Text = Marshal.StringToCoTaskMemUni(text) }; // VT_LPWSTR
                try { store.SetValue(ref k, ref v); } finally { Marshal.FreeCoTaskMem(v.Text); }
            }
            var me = Environment.ProcessPath!;
            // Only the identity: with an icon given here as well, Windows keeps the first one and does not follow a change of skin.
            // Each copy of Foyer on the PC has its own, so they do not end up in one group.
            Set(5, "Foyer." + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(me.ToLowerInvariant())))[..12]);
            store.Commit();
            Marshal.ReleaseComObject(store);
        }
        catch (Exception e) { Store.Log("taskbar: " + e.Message); }
    }
}
