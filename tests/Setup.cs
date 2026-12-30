using System.IO;
using System.Runtime.CompilerServices;
[assembly: Xunit.CollectionBehavior(DisableTestParallelization = true)] // Foyer keeps some things once for the whole program
namespace Foyer.Tests;

static class Setup
{
    public static readonly string Data = Path.Combine(Path.GetTempPath(), "foyer-tests-" + Guid.NewGuid().ToString("N"));

    /// <summary>Before anything of Foyer runs: an empty data folder of its own, and the remote only on this PC.</summary>
    [ModuleInitializer]
    internal static void Start()
    {
        Directory.CreateDirectory(Data);
        Environment.SetEnvironmentVariable("FOYER_DATA", Data);
        Environment.SetEnvironmentVariable("FOYER_REMOTE_LOOPBACK", "1");
        Services.Load([]);
        AppDomain.CurrentDomain.ProcessExit += (_, _) => { try { Directory.Delete(Data, true); } catch (IOException) { } };
    }
}
