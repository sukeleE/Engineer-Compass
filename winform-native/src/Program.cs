using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr dpiContext);

        [STAThread]
        private static void Main(string[] args)
        {
            try
            {
                TraceRun("main-start");
                try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                MaterialTheme.Apply();
                Application.ThreadException += (s, e) => WriteCrash(e.Exception);
                AppDomain.CurrentDomain.UnhandledException += (s, e) => WriteCrash(e.ExceptionObject as Exception);

                string apiBase = Environment.GetEnvironmentVariable("EC_API_BASE");
                AppState state = new AppState(apiBase);

                string screenshot = ArgValue(args, "--screenshot");
                if (!string.IsNullOrWhiteSpace(screenshot))
                {
                    string page = ArgValue(args, "--page");
                    if (string.IsNullOrWhiteSpace(page)) page = "home";
                    TraceRun("screenshot-mode " + page);
                    RunScreenshot(state, page, screenshot);
                    return;
                }

                string loginScreenshot = ArgValue(args, "--screenshot-login");
                if (!string.IsNullOrWhiteSpace(loginScreenshot))
                {
                    RunLoginScreenshot(state, loginScreenshot, false, ArgInt(args, "--width"), ArgInt(args, "--height"));
                    return;
                }

                string resizeScreenshot = ArgValue(args, "--screenshot-resize");
                if (!string.IsNullOrWhiteSpace(resizeScreenshot))
                {
                    RunResponsiveScreenshot(state, resizeScreenshot);
                    return;
                }

                string resizeMainScreenshot = ArgValue(args, "--screenshot-resize-main");
                if (!string.IsNullOrWhiteSpace(resizeMainScreenshot))
                {
                    RunResponsiveMainScreenshot(state, resizeMainScreenshot, ArgValue(args, "--page"));
                    return;
                }

                string competitionDetailScreenshot = ArgValue(args, "--screenshot-competition-detail");
                if (!string.IsNullOrWhiteSpace(competitionDetailScreenshot))
                {
                    RunCompetitionDetailScreenshot(state, competitionDetailScreenshot);
                    return;
                }

                string emailScreenshot = ArgValue(args, "--screenshot-login-email");
                if (!string.IsNullOrWhiteSpace(emailScreenshot))
                {
                    RunLoginScreenshot(state, emailScreenshot, true, ArgInt(args, "--width"), ArgInt(args, "--height"));
                    return;
                }

                string githubScreenshot = ArgValue(args, "--screenshot-github");
                if (!string.IsNullOrWhiteSpace(githubScreenshot))
                {
                    RunGithubScreenshot(state, githubScreenshot);
                    return;
                }

                Application.Run(new StartupForm(state));
            }
            catch (Exception ex)
            {
                WriteCrash(ex);
            }
        }

        private static void WriteCrash(Exception ex)
        {
            try
            {
                string path = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "crash.log");
                File.WriteAllText(path, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "\r\n" + (ex == null ? "unknown" : ex.ToString()));
            }
            catch { }
        }

        private static void TraceRun(string text)
        {
            if (Environment.GetEnvironmentVariable("EC_DEBUG_TRACE") != "1") return;
            try
            {
                File.AppendAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "trace.log"),
                    DateTime.Now.ToString("HH:mm:ss.fff") + " " + text + "\r\n");
            }
            catch { }
        }

        private static void RunLoginScreenshot(AppState state, string path, bool emailMode, int width, int height)
        {
            LoginForm form = new LoginForm(state);
            if (width > 800 && height > 600) form.ClientSize = new Size(width, height);
            form.StartPosition = FormStartPosition.Manual;
            form.Location = new Point(-32000, -32000);
            form.ShowInTaskbar = false;
            form.Shown += async (s, e) => {
                if (emailMode)
                {
                    await Task.Delay(200);
                    try { form.ShowEmailLoginMode(); }
                    catch (Exception ex)
                    {
                        try { File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "email-mode-error.log"), ex.ToString()); } catch { }
                    }
                }
                await Task.Delay(3500);
                try
                {
                    string fullPath = Path.GetFullPath(path);
                    string dir = Path.GetDirectoryName(fullPath);
                    if (!string.IsNullOrWhiteSpace(dir)) Directory.CreateDirectory(dir);
                    using (Bitmap bitmap = new Bitmap(form.Width, form.Height))
                    {
                        form.DrawToBitmap(bitmap, new Rectangle(0, 0, form.Width, form.Height));
                        bitmap.Save(fullPath, ImageFormat.Png);
                    }
                }
                catch (Exception ex)
                {
                    WriteCrash(ex);
                }
                finally
                {
                    form.Close();
                }
            };
            Application.Run(form);
        }

        private static void RunResponsiveScreenshot(AppState state, string path)
        {
            LoginForm form = new LoginForm(state);
            form.StartPosition = FormStartPosition.Manual;
            form.Location = new Point(20, 20);
            form.ShowInTaskbar = false;
            form.TopMost = true;
            form.Shown += async (s, e) => {
                await Task.Delay(800);
                string fullPath = Path.GetFullPath(path);
                string dir = Path.GetDirectoryName(fullPath);
                string stem = Path.GetFileNameWithoutExtension(fullPath);
                if (!string.IsNullOrWhiteSpace(dir)) Directory.CreateDirectory(dir);
                CaptureVisibleForm(form, Path.Combine(dir, stem + "-initial.png"));
                form.ClientSize = new Size(980, 660);
                Application.DoEvents();
                await Task.Delay(500);
                CaptureVisibleForm(form, Path.Combine(dir, stem + "-small.png"));
                form.ClientSize = new Size(1400, 820);
                Application.DoEvents();
                await Task.Delay(500);
                CaptureVisibleForm(form, Path.Combine(dir, stem + "-large.png"));
                form.Close();
            };
            Application.Run(form);
        }

        private static void CaptureVisibleForm(Form form, string path)
        {
            form.Activate();
            form.Refresh();
            Application.DoEvents();
            using (Bitmap bitmap = new Bitmap(form.Width, form.Height))
            using (Graphics graphics = Graphics.FromImage(bitmap))
            {
                graphics.CopyFromScreen(form.Left, form.Top, 0, 0, form.Size);
                bitmap.Save(path, ImageFormat.Png);
            }
        }

        private static void RunResponsiveMainScreenshot(AppState state, string path, string page)
        {
            string targetPage = string.IsNullOrWhiteSpace(page) ? "home" : page;
            MainForm form = new MainForm(state, targetPage);
            form.StartPosition = FormStartPosition.Manual;
            form.Location = new Point(20, 20);
            form.ShowInTaskbar = false;
            form.TopMost = true;
            form.Shown += async (s, e) => {
                await Task.Delay(4500);
                string fullPath = Path.GetFullPath(path);
                string dir = Path.GetDirectoryName(fullPath);
                string stem = Path.GetFileNameWithoutExtension(fullPath);
                if (!string.IsNullOrWhiteSpace(dir)) Directory.CreateDirectory(dir);
                form.ClientSize = new Size(1260, 800);
                Application.DoEvents();
                await Task.Delay(500);
                CaptureVisibleForm(form, Path.Combine(dir, stem + "-small.png"));
                form.ClientSize = new Size(1600, 900);
                Application.DoEvents();
                await Task.Delay(500);
                CaptureVisibleForm(form, Path.Combine(dir, stem + "-large.png"));
                form.Close();
            };
            Application.Run(form);
        }

        private static void RunCompetitionDetailScreenshot(AppState state, string path)
        {
            List<Dictionary<string, object>> rows = state.Api.GetRowsAsync("/competition").GetAwaiter().GetResult();
            if (rows.Count == 0) throw new Exception("竞赛库没有可用于截图的数据");
            int id = JsonUtil.Int(rows[0], "id");
            Dictionary<string, object> detail = state.Api.GetObjectAsync("/competition/" + id).GetAwaiter().GetResult();
            CompetitionDetailDialog form = new CompetitionDetailDialog(state, detail);
            form.StartPosition = FormStartPosition.Manual;
            form.Location = new Point(20, 20);
            form.ShowInTaskbar = false;
            form.TopMost = true;
            form.Shown += async (s, e) => {
                await Task.Delay(1200);
                CaptureVisibleForm(form, Path.GetFullPath(path));
                form.Close();
            };
            Application.Run(form);
        }

        private static void RunGithubScreenshot(AppState state, string path)
        {
            GithubLoginForm form = new GithubLoginForm(state);
            form.StartPosition = FormStartPosition.Manual;
            form.Location = new Point(-32000, -32000);
            form.ShowInTaskbar = false;
            form.Shown += async (s, e) => {
                await Task.Delay(9000);
                try
                {
                    string fullPath = Path.GetFullPath(path);
                    using (Bitmap bitmap = new Bitmap(form.Width, form.Height))
                    {
                        form.DrawToBitmap(bitmap, new Rectangle(0, 0, form.Width, form.Height));
                        bitmap.Save(fullPath, ImageFormat.Png);
                    }
                }
                catch (Exception ex)
                {
                    WriteCrash(ex);
                }
                finally
                {
                    form.Close();
                }
            };
            Application.Run(form);
        }

        private static void RunScreenshot(AppState state, string page, string path)
        {
            try { File.WriteAllText(Path.GetFullPath(path) + ".page.txt", page); } catch { }
            MainForm form = new MainForm(state, page);
            TraceRun("mainform-created");
            form.StartPosition = FormStartPosition.Manual;
            form.Location = new Point(-32000, -32000);
            form.ShowInTaskbar = false;
            form.ClientSize = new Size(1600, 980);
            form.Shown += async (s, e) => {
                TraceRun("mainform-shown");
                await Task.Delay(500);
                await Task.Delay(12000);
                TraceRun("bitmap-start");
                try
                {
                    string fullPath = Path.GetFullPath(path);
                    string dir = Path.GetDirectoryName(fullPath);
                    if (!string.IsNullOrWhiteSpace(dir)) Directory.CreateDirectory(dir);
                    using (Bitmap bitmap = new Bitmap(form.Width, form.Height))
                    {
                        form.DrawToBitmap(bitmap, new Rectangle(0, 0, form.Width, form.Height));
                        bitmap.Save(fullPath, ImageFormat.Png);
                    }
                    TraceRun("bitmap-saved");
                }
                catch (Exception ex)
                {
                    WriteCrash(ex);
                }
                finally
                {
                    form.Close();
                }
            };
            Application.Run(form);
        }

        private static string ArgValue(string[] args, string name)
        {
            if (args == null) return "";
            for (int i = 0; i < args.Length; i++)
            {
                if (string.Equals(args[i], name, StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                    return args[i + 1];
            }
            return "";
        }

        private static int ArgInt(string[] args, string name)
        {
            int value;
            return int.TryParse(ArgValue(args, name), out value) ? value : 0;
        }
    }
}
