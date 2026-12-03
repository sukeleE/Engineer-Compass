using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class FeishuBindDialog : Form
    {
        private readonly AppState _state;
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
        private bool _polling;
        private bool _closedByUser;

        public bool Bound { get; private set; }

        public FeishuBindDialog(AppState state)
        {
            _state = state;
            Text = "绑定飞书账号";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(640, 442);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;
            Theme.DoubleBuffer(this);

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(28) };
            Label icon = new Label
            {
                Text = "FS",
                Size = new Size(52, 52),
                Location = new Point(28, 26),
                BackColor = Theme.Primary,
                ForeColor = Color.White,
                TextAlign = ContentAlignment.MiddleCenter,
                Font = Theme.Font(12F, FontStyle.Bold)
            };
            Label title = new Label
            {
                Text = "绑定飞书账号",
                Font = Theme.Font(16F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(96, 28)
            };
            _status = new Label
            {
                Text = "正在创建飞书授权请求…",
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
                Location = new Point(30, 118)
            };
            _urlBox = new TextBox
            {
                Location = new Point(30, 140),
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
                Location = new Point(30, 210)
            };
            _openAuth.Tag = _openAuth.BackColor;
            _openAuth.Click += (s, e) => OpenAuth();
            _copyUrl = new ModernButton
            {
                Text = "复制链接",
                Size = new Size(104, 38),
                Location = new Point(166, 210),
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
                Location = new Point(280, 210),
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
                Location = new Point(394, 210),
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
                Location = new Point(30, 262),
                Size = new Size(548, 6)
            };
            _detail = new Label
            {
                Text = "绑定后可在日程笔记、进度汇报和资源分享中使用飞书文档。授权在系统浏览器中完成。",
                Font = Theme.Font(8.7F),
                ForeColor = Theme.Subtle,
                AutoSize = false,
                Size = new Size(548, 92),
                Location = new Point(30, 282)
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
            _status.Text = "正在创建飞书授权请求…";
            _detail.Text = "正在向服务器申请一次性飞书授权地址。";
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/feishu/oauth/auth?desktop=1");
                string url = JsonUtil.Str(result, "url");
                if (string.IsNullOrWhiteSpace(url)) throw new Exception("服务端未返回飞书授权地址。");
                _authUrl = url;
                _urlBox.Text = url;
                _oauthState = ReadQueryValue(url, "state");
                if (string.IsNullOrWhiteSpace(_oauthState)) throw new Exception("授权地址缺少 state 参数。");
                _openAuth.Enabled = true;
                _copyUrl.Enabled = true;
                _checkNow.Enabled = true;
                StartPolling();
                OpenAuth();
            }
            catch (Exception ex)
            {
                ShowError(ex.Message);
            }
        }

        private void OpenAuth()
        {
            if (string.IsNullOrWhiteSpace(_authUrl)) return;
            bool opened = BrowserLauncher.Open(_authUrl);
            if (opened)
            {
                _status.ForeColor = Theme.Muted;
                _status.Text = "授权页已交给浏览器";
                _detail.Text = "请在浏览器中完成飞书授权。若浏览器没有出现在前台，请复制上方链接到任意浏览器。完成后客户端会自动继续。";
            }
            else
            {
                _status.ForeColor = Theme.Accent;
                _status.Text = "自动打开浏览器失败，请复制授权链接";
                _detail.Text = "请复制上方链接到浏览器打开，完成授权后点击“检查结果”。"
                    + (string.IsNullOrWhiteSpace(BrowserLauncher.LastError) ? "" : "\r\n" + UiText.Short(BrowserLauncher.LastError, 140));
            }
        }

        private void CopyUrl()
        {
            try
            {
                Clipboard.SetText(_authUrl);
                _status.ForeColor = Theme.PrimaryDark;
                _status.Text = "授权链接已复制";
            }
            catch (Exception ex)
            {
                _status.ForeColor = Theme.Danger;
                _status.Text = "复制失败：" + UiText.Short(ex.Message, 60);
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
            if (_closedByUser || string.IsNullOrWhiteSpace(_oauthState) || _polling) return;
            _polling = true;
            try
            {
                _attempts++;
                if (_attempts > 220) throw new Exception("授权等待超时，请重新获取授权链接。");
                if (manual)
                {
                    _checkNow.Enabled = false;
                    _checkNow.Text = "检查中…";
                }
                string path = "/feishu/oauth/desktop-result?state=" + Uri.EscapeDataString(_oauthState)
                    + "&_=" + DateTime.UtcNow.Ticks;
                Dictionary<string, object> result = await _state.Api.GetObjectAsync(path);
                if (JsonUtil.Bool(result, "pending"))
                {
                    if (manual)
                    {
                        _status.ForeColor = Theme.Muted;
                        _status.Text = "尚未收到飞书授权结果";
                    }
                    return;
                }
                string error = JsonUtil.Str(result, "error");
                if (!string.IsNullOrWhiteSpace(error)) throw new Exception(error);
                if (!JsonUtil.Bool(result, "bound")) throw new Exception("飞书绑定结果无效，请重新获取授权链接。");
                StopPolling();
                Bound = true;
                _progress.Visible = false;
                _checkNow.Enabled = false;
                _status.ForeColor = Theme.PrimaryDark;
                _status.Text = "飞书账号已绑定";
                _detail.Text = "绑定结果已同步，正在返回账号安全页…";
                DialogResult = DialogResult.OK;
                Close();
            }
            catch (Exception ex)
            {
                if (manual || _attempts > 220)
                {
                    ShowError(ex.Message);
                }
                else if (_attempts % 4 == 0)
                {
                    _status.Text = "等待飞书授权结果… " + UiText.Short(ex.Message, 28);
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

        private void ShowError(string message)
        {
            StopPolling();
            _progress.Visible = false;
            _status.ForeColor = Theme.Danger;
            _status.Text = "飞书绑定未完成";
            _detail.Text = message;
            _openAuth.Enabled = true;
            _copyUrl.Enabled = !string.IsNullOrWhiteSpace(_authUrl);
            _checkNow.Enabled = !string.IsNullOrWhiteSpace(_oauthState);
        }

        private static string ReadQueryValue(string url, string key)
        {
            try
            {
                foreach (string pair in new Uri(url).Query.TrimStart('?').Split('&'))
                {
                    string[] parts = pair.Split(new[] { '=' }, 2);
                    if (parts.Length == 2 && parts[0] == key) return Uri.UnescapeDataString(parts[1]);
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
    }
}
