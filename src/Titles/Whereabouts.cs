using System.Net.Http;
using System.Text.RegularExpressions;
namespace Foyer;

/// <summary>The country this PC appears to be in, which a VPN changes. Streaming services decide what to show in the same way.</summary>
public static class Whereabouts
{
    static readonly string Url = Environment.GetEnvironmentVariable("FOYER_WHERE") ?? "https://www.cloudflare.com/cdn-cgi/trace";

    /// <summary>Two-letter country code, or null when it cannot be told (offline, or a VPN half-way through connecting).</summary>
    public static async Task<string?> Country()
    {
        try
        {
            // A new connection every time: a kept one could still be running outside the VPN.
            using var http = new HttpClient(new SocketsHttpHandler { AllowAutoRedirect = false }) { Timeout = TimeSpan.FromSeconds(4) };
            var m = Regex.Match(await http.GetStringAsync(Url), "^loc=([A-Z]{2})\\r?$", RegexOptions.Multiline);
            return m.Success && m.Groups[1].Value is not ("XX" or "T1") ? m.Groups[1].Value : null;
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException) { return null; }
    }
}
