using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class GithubLoginForm : Form
    {
        private readonly AppState _state;
        private readonly bool _bindMode;
        private readonly Label _status;
        private readonly Label _detail;
        private readonly TextBox _urlBox;
        private readonly ProgressBar _progress;
        private readonly ModernButton _openAuth;
        private readonly ModernButton _copyUrl;
        private readonly ModernButton _checkNow;
        private readonly ModernButton _cancel;
        private Timer _pollTimer;
        private string _oauthState;
        private string _authUrl;
        private int _attempts;
        private bool _closedByUser;
        private bool _polling;

        public string Token { get; private set; }
        public Dictionary<string, object> User { get; private set; }
        public bool Bound { get; private set; }

        public GithubLoginForm(AppState state) : this(state, false)
        {
        }

        public GithubLoginForm(AppState state, bool bindMode)
        {
            _state = state;
            _bindMode = bindMode;
            Text = bindMode ? "绑定 GitHub 账号" : "GitHub 登录";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(640, 458);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;
            Theme.DoubleBuffer(this);

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(28) };
            Label icon = new Label
            {
                Text = "GH",
                Size = new Size(52, 52),
                Location = new Point(28, 26),
                BackColor = Color.FromArgb(36, 41, 47),
                ForeColor = Color.White,
                TextAlign = ContentAlignment.MiddleCenter,
                Font = Theme.Font(13F, FontStyle.Bold)
            };
            Label title = new Label
            {
                Text = bindMode ? "绑定 GitHub 账号" : "在浏览器中完成 GitHub 授权",
                Font = Theme.Font(16F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(96, 28)
            };
            _status = new Label
            {
                Text = bindMode ? "正在创建 GitHub 绑定请求…" : "正在创建安全登录请求…",
                Font = Theme.Font(9.2F),
                ForeColor = Theme.Muted,
                AutoSize = false,
                Size = new Size(470, 42),
                Location = new Point(98, 64)
            };
            Label urlLabel = new Label
            {
                Text = "授权地址",
                Font = Theme.Font(8.2F, FontStyle.Bold),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(30, 122)
            };
            _urlBox = new TextBox
            {
                Location = new Point(30, 144),
                Size = new Size(548, 56),
                Multiline = true,
                ReadOnly = true,
                WordWrap = true,
                ScrollBars = ScrollBars.Vertical,
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(8.3F),
                Text = "正在获取授权地址…"
            };
            _urlBox.Click += (s, e) => _urlBox.SelectAll();

            _openAuth = new ModernButton
            {
                Text = "打开授权页",
                Size = new Size(126, 38),
                Location = new Point(30, 214)
            };
            _openAuth.Tag = _openAuth.BackColor;
            _openAuth.Click += async (s, e) => await OpenAuthAsync();
            _copyUrl = new ModernButton
            {
                Text = "复制链接",
                Size = new Size(104, 38),
                Location = new Point(166, 214),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border,
                Enabled = false
            };
            _copyUrl.Tag = _copyUrl.BackColor;
            _copyUrl.Click += (s, e) => CopyUrl();
            _checkNow = new ModernButton
            {
                Text = "检查结果",
                Size = new Size(104, 38),
                Location = new Point(280, 214),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border,
                Enabled = false
            };
            _checkNow.Tag = _checkNow.BackColor;
            _checkNow.Click += async (s, e) => await PollAsync(true);
            _cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(394, 214),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            _cancel.Tag = _cancel.BackColor;
            _cancel.Click += (s, e) =>
            {
                _closedByUser = true;
                DialogResult = DialogResult.Cancel;
                Close();
            };

            _progress = new ProgressBar
            {
                Style = ProgressBarStyle.Marquee,
                MarqueeAnimationSpeed = 28,
                Location = new Point(30, 266),
                Size = new Size(548, 6)
            };
            _detail = new Label
            {
                Text = bindMode
                    ? "桌面端不会嵌入网页。授权在系统浏览器中完成，完成后客户端会自动读取一次性绑定结果。"
                    : "桌面端不会嵌入网页。授权在系统浏览器中完成，完成后客户端会自动读取一次性登录结果。",
                Font = Theme.Font(8.7F),
                ForeColor = Theme.Subtle,
                AutoSize = false,
                Size = new Size(548, 92),
                Location = new Point(30, 286)
            };

            card.Controls.AddRange(new Control[] {
                icon, title, _status, urlLabel, _urlBox,
                _openAuth, _copyUrl, _checkNow, _cancel, _progress, _detail
            });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = _openAuth;
            CancelButton = _cancel;

            Shown += async (s, e) =>
            {
                Theme.FadeIn(this);
                await StartOAuthAsync();
            };
            FormClosed += (s, e) => StopPolling();
            FormClosing += (s, e) => _closedByUser = true;
        }

        private async Task StartOAuthAsync()
        {
            StopPolling();
            _attempts = 0;
            _oauthState = "";
            _authUrl = "";
            _openAuth.Enabled = false;
            _copyUrl.Enabled = false;
            _checkNow.Enabled = false;
            _progress.Visible = true;
            _status.ForeColor = Theme.Muted;
            _status.Text = _bindMode ? "正在创建 GitHub 绑定请求…" : "正在创建安全登录请求…";
            _urlBox.Text = "正在获取授权地址…";
            _detail.Text = "正在向服务器申请一次性 GitHub 授权地址。";
            Log((_bindMode ? "bind" : "login") + "-request-start");

            try
            {
                string requestPath = _bindMode
                    ? "/github/oauth/auth?desktop=1"
                    : "/github/oauth/login?desktop=1";
                Dictionary<string, object> result = await _state.Api.GetObjectAsync(requestPath);
                string url = JsonUtil.Str(result, "url");
                if (string.IsNullOrWhiteSpace(url)) throw new Exception("服务端未返回 GitHub 授权地址。");
                _authUrl = url;
                _urlBox.Text = url;
                _copyUrl.Enabled = true;
                _oauthState = ReadQueryValue(url, "state");
                if (string.IsNullOrWhiteSpace(_oauthState)) throw new Exception("授权地址缺少 state 参数。");
                _openAuth.Enabled = true;
                _checkNow.Enabled = true;
                Log((_bindMode ? "bind" : "login") + "-url-ready state=" + UiText.Short(_oauthState, 8));
                StartPolling();
                OpenAuthFromCurrentUrl();
            }
            catch (Exception ex)
            {
                Log((_bindMode ? "bind" : "login") + "-request-error " + ex);
                ShowError(ex.Message, true);
            }
        }

        private async Task OpenAuthAsync()
        {
            if (string.IsNullOrWhiteSpace(_authUrl))
            {
                await StartOAuthAsync();
                return;
            }
            OpenAuthFromCurrentUrl();
        }

        private void OpenAuthFromCurrentUrl()
        {
            if (string.IsNullOrWhiteSpace(_authUrl)) return;
            bool opened = BrowserLauncher.Open(_authUrl);
            Log("browser-open opened=" + opened
                + " strategy=" + BrowserLauncher.LastStrategy
                + " command=" + BrowserLauncher.LastCommand
                + " error=" + BrowserLauncher.LastError);
            if (opened)
            {
                _status.ForeColor = Theme.Muted;
                _status.Text = "授权页已交给浏览器";
                _detail.Text = _bindMode
                    ? "请在浏览器中完成 GitHub 授权。若浏览器没有出现在前台，请使用“复制链接”粘贴到任意浏览器。完成后回到此窗口，客户端会自动完成绑定。"
                    : "请在浏览器中完成 GitHub 授权。若浏览器没有出现在前台，请使用“复制链接”粘贴到任意浏览器。完成后回到此窗口，客户端会自动继续登录。";
                _openAuth.Text = "再次打开";
            }
            else
            {
                _status.ForeColor = Theme.Accent;
                _status.Text = "自动打开浏览器失败，请复制授权链接";
                _detail.Text = "可以将上方链接复制到 Edge、Chrome 或其他浏览器打开。授权完成后点击“检查结果”即可继续。"
                    + (string.IsNullOrWhiteSpace(BrowserLauncher.LastError) ? "" : "\r\n" + UiText.Short(BrowserLauncher.LastError, 150));
                _openAuth.Text = "再试一次";
            }
        }

        private void CopyUrl()
        {
            if (string.IsNullOrWhiteSpace(_authUrl)) return;
            try
            {
                Clipboard.SetText(_authUrl);
                _status.ForeColor = Theme.PrimaryDark;
                _status.Text = "授权链接已复制";
                _detail.Text = "请将链接粘贴到浏览器地址栏，完成 GitHub 授权后返回此窗口点击“检查结果”。";
            }
            catch (Exception ex)
            {
                _status.ForeColor = Theme.Danger;
                _status.Text = "复制失败";
                _detail.Text = "请手动选中上方授权地址并复制。\r\n" + UiText.Short(ex.Message, 150);
            }
        }

        private void StartPolling()
        {
            StopPolling();
            _pollTimer = new Timer { Interval = 1500 };
            _pollTimer.Tick += async (s, e) => await PollAsync(false);
            _pollTimer.Start();
        }

        private async Task PollAsync(bool manual)
        {
            if (_closedByUser || string.IsNullOrWhiteSpace(_oauthState)) return;
            if (_polling)
            {
                if (manual) _detail.Text = "正在检查授权结果，请稍候…";
                return;
            }
            _polling = true;
            try
            {
                _attempts++;
                if (_attempts > 220)
                {
                    ShowError("授权等待超时，请重新获取授权链接。", true);
                    return;
                }
                if (manual)
                {
                    _checkNow.Enabled = false;
                    _checkNow.Text = "检查中…";
                }
                string path = "/github/oauth/desktop-result?state=" + Uri.EscapeDataString(_oauthState)
                    + "&_=" + DateTime.UtcNow.Ticks;
                Dictionary<string, object> result = await _state.Api.GetObjectAsync(path);
                if (JsonUtil.Bool(result, "pending"))
                {
                    if (manual)
                    {
                        _status.ForeColor = Theme.Muted;
                        _status.Text = "尚未收到授权结果";
                        _detail.Text = "请确认浏览器中已经完成 GitHub 授权，然后稍等片刻再次检查。";
                    }
                    return;
                }

                string error = JsonUtil.Str(result, "error");
                if (!string.IsNullOrWhiteSpace(error))
                {
                    Log("oauth-result-error " + error);
                    ShowError(error, true);
                    return;
                }
                string token = JsonUtil.Str(result, "token");
                Dictionary<string, object> user = JsonUtil.Dict(result, "user");
                if (_bindMode && JsonUtil.Bool(result, "bound"))
                {
                    Log("bind-result-ok login=" + JsonUtil.Str(result, "login"));
                    StopPolling();
                    Bound = true;
                    _progress.Visible = false;
                    _checkNow.Enabled = false;
                    _status.ForeColor = Theme.PrimaryDark;
                    _status.Text = "GitHub 账号已绑定";
                    _detail.Text = "绑定结果已同步，正在返回账号安全页…";
                    DialogResult = DialogResult.OK;
                    Close();
                    return;
                }
                if (_bindMode)
                {
                    ShowError("GitHub 绑定结果无效，请重新获取授权链接。", true);
                    return;
                }
                if (string.IsNullOrWhiteSpace(token))
                {
                    ShowError("GitHub 登录结果无效，请重新获取授权链接。", true);
                    return;
                }
                Log("oauth-result-ok user=" + JsonUtil.Str(user, "username"));
                StopPolling();
                Token = token;
                User = user;
                _progress.Visible = false;
                _checkNow.Enabled = false;
                _status.ForeColor = Theme.PrimaryDark;
                _status.Text = "GitHub 授权成功";
                _detail.Text = "正在进入桌面工作台…";
                DialogResult = DialogResult.OK;
                Close();
            }
            catch (Exception ex)
            {
                Log("oauth-poll-error " + ex);
                if (manual)
                {
                    _status.ForeColor = Theme.Danger;
                    _status.Text = "暂时无法检查授权结果";
                    _detail.Text = UiText.Short(ex.Message, 170);
                }
                else if (_attempts % 4 == 0)
                {
                    _status.Text = "等待授权结果… " + UiText.Short(ex.Message, 30);
                }
            }
            finally
            {
                _polling = false;
                if (!_closedByUser && !IsDisposed)
                {
                    _checkNow.Text = "检查结果";
                    _checkNow.Enabled = !string.IsNullOrWhiteSpace(_oauthState);
                }
            }
        }

        private void ShowError(string message, bool canRetry)
        {
            StopPolling();
            _progress.Visible = false;
            _status.ForeColor = Theme.Danger;
            _status.Text = _bindMode ? "GitHub 绑定未完成" : "GitHub 登录未完成";
            _detail.Text = message;
            _openAuth.Enabled = canRetry;
            _openAuth.Text = "重新获取链接";
            _copyUrl.Enabled = !string.IsNullOrWhiteSpace(_authUrl);
            _checkNow.Enabled = canRetry && !string.IsNullOrWhiteSpace(_oauthState);
        }

        private static string ReadQueryValue(string url, string key)
        {
            try
            {
                string query = new Uri(url).Query;
                foreach (string pair in query.TrimStart('?').Split('&'))
                {
                    string[] parts = pair.Split(new[] { '=' }, 2);
                    if (parts.Length == 2 && parts[0] == key)
                        return Uri.UnescapeDataString(parts[1]);
                }
            }
            catch { }
            return "";
        }

        private void StopPolling()
        {
            if (_pollTimer == null) return;
            _pollTimer.Stop();
            _pollTimer.Dispose();
            _pollTimer = null;
        }

        private static void Log(string message)
        {
            try
            {
                string dir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "data");
                Directory.CreateDirectory(dir);
                File.AppendAllText(
                    Path.Combine(dir, "github-login.log"),
                    DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")
                        + "  " + (message ?? "").Replace("\r", " ").Replace("\n", " ") + Environment.NewLine);
            }
            catch { }
        }
    }
}
