using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    internal static class BrowserLauncher
    {
        public static bool Open(string url)
        {
            if (string.IsNullOrWhiteSpace(url)) return false;
            string profile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "data", "auth-browser");
            Directory.CreateDirectory(profile);

            string edge = FirstExisting(
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                    "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                    "Microsoft", "Edge", "Application", "msedge.exe"));
            if (!string.IsNullOrWhiteSpace(edge))
                return StartWithProfile(edge, profile, url);

            string chrome = FirstExisting(
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                    "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                    "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "Google", "Chrome", "Application", "chrome.exe"));
            if (!string.IsNullOrWhiteSpace(chrome))
                return StartWithProfile(chrome, profile, url);

            try
            {
                Process.Start(new ProcessStartInfo { FileName = url, UseShellExecute = true });
                return true;
            }
            catch (Exception ex)
            {
                MessageBox.Show("无法打开浏览器：\r\n" + ex.Message, "GitHub 登录", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return false;
            }
        }

        private static bool StartWithProfile(string executable, string profile, string url)
        {
            try
            {
                ProcessStartInfo info = new ProcessStartInfo
                {
                    FileName = executable,
                    Arguments = "--user-data-dir=\"" + profile + "\" --no-first-run --new-window \"" + url.Replace("\"", "%22") + "\"",
                    UseShellExecute = false,
                    WorkingDirectory = Path.GetDirectoryName(executable)
                };
                Process.Start(info);
                return true;
            }
            catch (Exception ex)
            {
                MessageBox.Show("无法启动独立授权浏览器：\r\n" + ex.Message, "GitHub 登录", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return false;
            }
        }

        private static string FirstExisting(params string[] paths)
        {
            foreach (string path in paths)
                if (!string.IsNullOrWhiteSpace(path) && File.Exists(path)) return path;
            return "";
        }
    }
}
