using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class StartupForm : Form
    {
        private readonly AppState _state;
        private readonly Label _status;
        private readonly ProgressBar _progress;

        public StartupForm(AppState state)
        {
            _state = state;
            Text = "Engineer-Compass";
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(440, 260);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(30) };
            Label mark = new Label
            {
                Text = "EC",
                Size = new Size(58, 58),
                Location = new Point(30, 28),
                BackColor = Theme.Primary,
                ForeColor = Color.White,
                TextAlign = ContentAlignment.MiddleCenter,
                Font = Theme.Font(16F, FontStyle.Bold)
            };
            Label title = new Label
            {
                Text = "Engineer-Compass",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(106, 32)
            };
            Label sub = new Label
            {
                Text = "正在恢复桌面工作区",
                Font = Theme.Font(9.2F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(108, 65)
            };
            _progress = new ProgressBar
            {
                Style = ProgressBarStyle.Marquee,
                MarqueeAnimationSpeed = 28,
                Location = new Point(30, 128),
                Size = new Size(380, 6)
            };
            _status = new Label
            {
                Text = state.IsLoggedIn ? "正在验证登录状态…" : "准备登录…",
                Font = Theme.Font(8.7F),
                ForeColor = Theme.Subtle,
                AutoSize = false,
                Size = new Size(380, 44),
                Location = new Point(30, 154)
            };
            card.Controls.AddRange(new Control[] { mark, title, sub, _progress, _status });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            Shown += async (s, e) => {
                Theme.FadeIn(this);
                await StartAsync();
            };
        }

        private async Task StartAsync()
        {
            if (!_state.IsLoggedIn)
            {
                OpenLogin();
                return;
            }
            try
            {
                Dictionary<string, object> me = await _state.Api.GetObjectAsync("/auth/me");
                _state.SetUser(JsonUtil.Dict(me, "user"), JsonUtil.Rows(me, "teams"));
                _state.SaveSession();
                OpenMain();
            }
            catch (ApiException ex)
            {
                if (ex.StatusCode == 401 || ex.StatusCode == 403)
                {
                    _state.SignOut();
                    OpenLogin();
                }
                else
                {
                    _status.Text = "暂时无法验证账号，将使用本地资料进入工作台。";
                    OpenMain();
                }
            }
            catch
            {
                _status.Text = "网络连接较慢，将使用本地资料进入工作台。";
                OpenMain();
            }
        }

        private void OpenLogin()
        {
            Hide();
            LoginForm login = new LoginForm(_state);
            login.FormClosed += (s, e) => Close();
            login.Show();
        }

        private void OpenMain()
        {
            Hide();
            MainForm main = new MainForm(_state, "home");
            main.FormClosed += (s, e) => Close();
            main.Show();
        }
    }
}
