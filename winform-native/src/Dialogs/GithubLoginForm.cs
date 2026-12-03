using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class GithubLoginForm : Form
    {
        private readonly AppState _state;
        private readonly Label _status;
        private readonly Label _detail;
        private readonly ProgressBar _progress;
        private readonly ModernButton _retry;
        private readonly ModernButton _cancel;
        private Timer _pollTimer;
        private string _oauthState;
        private int _attempts;
        private bool _closedByUser;

        public string Token { get; private set; }
        public Dictionary<string, object> User { get; private set; }

        public GithubLoginForm(AppState state)
        {
            _state = state;
            Text = "GitHub 登录";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(520, 330);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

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
                Text = "在浏览器中完成 GitHub 授权",
                Font = Theme.Font(16F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(96, 28)
            };
            _status = new Label
            {
                Text = "正在创建安全登录请求…",
                Font = Theme.Font(9.2F),
                ForeColor = Theme.Muted,
                AutoSize = false,
                Size = new Size(390, 42),
                Location = new Point(98, 62)
            };
            _detail = new Label
            {
                Text = "桌面端不会嵌入网页。授权在系统浏览器中完成，完成后客户端会自动继续登录。",
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Subtle,
                AutoSize = false,
                Size = new Size(438, 52),
                Location = new Point(30, 124)
            };
            _progress = new ProgressBar
            {
                Style = ProgressBarStyle.Marquee,
                MarqueeAnimationSpeed = 28,
                Location = new Point(30, 188),
                Size = new Size(458, 6)
            };
            _retry = new ModernButton
            {
                Text = "重新打开授权页",
                Size = new Size(142, 38),
                Location = new Point(218, 242),
                Visible = false
            };
            _retry.Tag = _retry.BackColor;
            _retry.Click += async (s, e) => await StartOAuthAsync();
            _cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(92, 38),
                Location = new Point(368, 242),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            _cancel.Tag = _cancel.BackColor;
            _cancel.Click += (s, e) => {
                _closedByUser = true;
                DialogResult = DialogResult.Cancel;
                Close();
            };

            card.Controls.AddRange(new Control[] { icon, title, _status, _detail, _progress, _retry, _cancel });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = _retry;
            CancelButton = _cancel;

            Shown += async (s, e) => {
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
            _retry.Visible = false;
            _progress.Visible = true;
            _status.ForeColor = Theme.Muted;
            _status.Text = "正在创建安全登录请求…";
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/github/oauth/login?desktop=1");
                string url = JsonUtil.Str(result, "url");
                if (string.IsNullOrWhiteSpace(url)) throw new Exception("服务端未返回 GitHub 授权地址。");

                Uri parsed = new Uri(url);
                string query = parsed.Query;
                foreach (string pair in query.TrimStart('?').Split('&'))
                {
                    string[] parts = pair.Split(new[] { '=' }, 2);
                    if (parts.Length == 2 && parts[0] == "state")
                    {
                        _oauthState = Uri.UnescapeDataString(parts[1]);
                        break;
                    }
                }
                if (string.IsNullOrWhiteSpace(_oauthState)) throw new Exception("授权地址缺少 state 参数。");

                Process.Start(new ProcessStartInfo
                {
                    FileName = url,
                    UseShellExecute = true
                });
                _status.Text = "浏览器已打开，请完成 GitHub 授权";
                _detail.Text = "授权完成后返回此窗口，桌面端会自动读取一次性登录结果。请不要关闭当前窗口。";
                _pollTimer = new Timer { Interval = 1500 };
                _pollTimer.Tick += async (s, e) => await PollAsync();
                _pollTimer.Start();
            }
            catch (Exception ex)
            {
                ShowError(ex.Message);
            }
        }

        private async Task PollAsync()
        {
            if (_closedByUser || string.IsNullOrWhiteSpace(_oauthState)) return;
            _attempts++;
            if (_attempts > 120)
            {
                ShowError("授权等待超时，请重新打开授权页。");
                return;
            }
            try
            {
                string path = "/github/oauth/desktop-result?state=" + Uri.EscapeDataString(_oauthState)
                    + "&_=" + DateTime.UtcNow.Ticks;
                Dictionary<string, object> result = await _state.Api.GetObjectAsync(path);
                if (JsonUtil.Bool(result, "pending")) return;

                string error = JsonUtil.Str(result, "error");
                if (!string.IsNullOrWhiteSpace(error))
                {
                    ShowError(error);
                    return;
                }
                string token = JsonUtil.Str(result, "token");
                Dictionary<string, object> user = JsonUtil.Dict(result, "user");
                if (string.IsNullOrWhiteSpace(token))
                {
                    ShowError("GitHub 登录结果无效，请重试。");
                    return;
                }
                StopPolling();
                Token = token;
                User = user;
                _progress.Visible = false;
                _status.ForeColor = Theme.PrimaryDark;
                _status.Text = "GitHub 授权成功";
                _detail.Text = "正在进入桌面工作台…";
                DialogResult = DialogResult.OK;
                Close();
            }
            catch (Exception ex)
            {
                if (_attempts % 4 == 0) _status.Text = "等待授权结果… " + UiText.Short(ex.Message, 30);
            }
        }

        private void ShowError(string message)
        {
            StopPolling();
            _progress.Visible = false;
            _retry.Visible = true;
            _status.ForeColor = Theme.Danger;
            _status.Text = "GitHub 登录未完成";
            _detail.Text = message;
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
