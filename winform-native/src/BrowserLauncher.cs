using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    internal static class BrowserLauncher
    {
        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int command);

        public static string LastError { get; private set; }
        public static string LastStrategy { get; private set; }
        public static string LastCommand { get; private set; }

        public static bool Open(string url)
        {
            LastError = "";
            LastStrategy = "";
            LastCommand = "";
            if (string.IsNullOrWhiteSpace(url))
            {
                LastError = "授权地址为空。";
                return false;
            }

            string profile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "data", "auth-browser");
            try { Directory.CreateDirectory(profile); }
            catch (Exception ex)
            {
                LastError = "无法创建独立浏览器配置目录：" + ex.Message;
            }

            string edge = FirstExisting(
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                    "Microsoft", "Edge", "Application", "msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                    "Microsoft", "Edge", "Application", "msedge.exe"));
            if (!string.IsNullOrWhiteSpace(edge))
            {
                if (StartWithProfile(edge, profile, url, "Edge 独立窗口")) return true;
                if (StartWithArgs(edge, "--new-window \"" + url.Replace("\"", "%22") + "\"",
                    "Edge 新窗口")) return true;
            }

            string chrome = FirstExisting(
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                    "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                    "Google", "Chrome", "Application", "chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "Google", "Chrome", "Application", "chrome.exe"));
            if (!string.IsNullOrWhiteSpace(chrome))
            {
                if (StartWithProfile(chrome, profile, url, "Chrome 独立窗口")) return true;
                if (StartWithArgs(chrome, "--new-window \"" + url.Replace("\"", "%22") + "\"",
                    "Chrome 新窗口")) return true;
            }

            try
            {
                ProcessStartInfo info = new ProcessStartInfo { FileName = url, UseShellExecute = true };
                LastStrategy = "系统默认浏览器";
                LastCommand = url;
                Process.Start(info);
                return true;
            }
            catch (Exception ex)
            {
                LastError = "系统默认浏览器启动失败：" + ex.Message;
                return false;
            }
        }

        private static bool StartWithProfile(string executable, string profile, string url, string strategy)
        {
            return StartWithArgs(
                executable,
                "--user-data-dir=\"" + profile + "\""
                    + " --no-first-run --no-default-browser-check --disable-sync"
                    + " --app=\"" + url.Replace("\"", "%22") + "\"",
                strategy);
        }

        private static bool StartWithArgs(string executable, string arguments, string strategy)
        {
            try
            {
                DateTime startedAt = DateTime.Now;
                ProcessStartInfo info = new ProcessStartInfo
                {
                    FileName = executable,
                    Arguments = arguments,
                    UseShellExecute = false,
                    WorkingDirectory = Path.GetDirectoryName(executable)
                };
                LastStrategy = strategy;
                LastCommand = executable + " " + arguments;
                Process.Start(info);
                FocusBrowserWindow(Path.GetFileNameWithoutExtension(executable), startedAt);
                return true;
            }
            catch (Exception ex)
            {
                LastError = strategy + "启动失败：" + ex.Message;
                return false;
            }
        }

        private static string FirstExisting(params string[] paths)
        {
            foreach (string path in paths)
                if (!string.IsNullOrWhiteSpace(path) && File.Exists(path)) return path;
            return "";
        }

        private static void FocusBrowserWindow(string processName, DateTime startedAt)
        {
            ThreadPool.QueueUserWorkItem(delegate {
                for (int attempt = 0; attempt < 20; attempt++)
                {
                    Thread.Sleep(400);
                    try
                    {
                        foreach (Process process in Process.GetProcessesByName(processName))
                        {
                            try
                            {
                                if (process.StartTime < startedAt.AddSeconds(-2)) continue;
                                process.Refresh();
                                if (process.MainWindowHandle == IntPtr.Zero) continue;
                                ShowWindow(process.MainWindowHandle, 9);
                                SetForegroundWindow(process.MainWindowHandle);
                                return;
                            }
                            catch { }
                            finally { process.Dispose(); }
                        }
                    }
                    catch { }
                }
            });
        }
    }
}
