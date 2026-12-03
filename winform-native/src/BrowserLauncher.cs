using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace EngineerCompass.Native
{
    internal static class BrowserLauncher
    {
        private const int SW_SHOW = 5;
        private const int SW_RESTORE = 9;

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);

        [DllImport("user32.dll")]
        private static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool ShowWindowAsync(IntPtr hWnd, int command);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        public static string LastError { get; private set; }
        public static string LastStrategy { get; private set; }
        public static string LastCommand { get; private set; }
        public static string LastWindowTitle { get; private set; }

        public static bool Open(string url)
        {
            LastError = "";
            LastStrategy = "";
            LastCommand = "";
            LastWindowTitle = "";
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
                FocusBrowserWindow("github.com");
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
                FocusBrowserWindow("github.com");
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

        private static void FocusBrowserWindow(string titleHint)
        {
            ThreadPool.QueueUserWorkItem(delegate {
                try
                {
                    string[] hints = string.IsNullOrWhiteSpace(titleHint)
                        ? new[] { "github" }
                        : new[] { titleHint, "github" };
                    AppendLog("focus-start hint=" + titleHint);
                    for (int attempt = 0; attempt < 30; attempt++)
                    {
                        Thread.Sleep(attempt == 0 ? 250 : 350);
                        foreach (string hint in hints)
                        {
                            List<WindowCandidate> matches = FindWindows(hint);
                            if (matches.Count == 0) continue;
                            AppendLog("focus-found hint=" + hint + " count=" + matches.Count);
                            foreach (WindowCandidate candidate in matches)
                            {
                                if (RestoreAndFocus(candidate.Handle))
                                {
                                    LastWindowTitle = candidate.Title;
                                    AppendLog("focused title=" + candidate.Title
                                        + " process=" + candidate.ProcessName
                                        + " pid=" + candidate.ProcessId);
                                    return;
                                }
                            }
                        }
                    }
                    AppendLog("focus-window-not-found hint=" + titleHint);
                }
                catch (Exception ex)
                {
                    AppendLog("focus-error " + ex);
                }
            });
        }

        private static List<WindowCandidate> FindWindows(string hint)
        {
            List<WindowCandidate> rows = new List<WindowCandidate>();
            EnumWindows(delegate(IntPtr handle, IntPtr param) {
                int length = GetWindowTextLength(handle);
                if (length <= 0) return true;
                StringBuilder title = new StringBuilder(length + 1);
                GetWindowText(handle, title, title.Capacity);
                string text = title.ToString();
                if (text.IndexOf(hint, StringComparison.OrdinalIgnoreCase) < 0) return true;

                uint pid;
                GetWindowThreadProcessId(handle, out pid);
                string processName = "";
                try
                {
                    using (Process process = Process.GetProcessById((int)pid))
                        processName = process.ProcessName;
                }
                catch { processName = "unknown"; }

                rows.Add(new WindowCandidate
                {
                    Handle = handle,
                    Title = text,
                    ProcessId = (int)pid,
                    ProcessName = processName
                });
                return true;
            }, IntPtr.Zero);
            return rows;
        }

        private static bool RestoreAndFocus(IntPtr handle)
        {
            try
            {
                if (IsIconic(handle)) ShowWindowAsync(handle, SW_RESTORE);
                ShowWindowAsync(handle, SW_SHOW);
                ShowWindowAsync(handle, SW_RESTORE);
                SetForegroundWindow(handle);
                return true;
            }
            catch (Exception ex)
            {
                AppendLog("restore-error " + ex);
                return false;
            }
        }

        private static void AppendLog(string text)
        {
            try
            {
                string dir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "data");
                Directory.CreateDirectory(dir);
                File.AppendAllText(Path.Combine(dir, "browser-window.log"),
                    DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + text + Environment.NewLine);
            }
            catch { }
        }

        private sealed class WindowCandidate
        {
            public IntPtr Handle { get; set; }
            public string Title { get; set; }
            public int ProcessId { get; set; }
            public string ProcessName { get; set; }
        }
    }
}
