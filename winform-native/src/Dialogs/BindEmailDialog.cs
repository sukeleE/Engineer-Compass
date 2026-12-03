using System;
using System.Collections.Generic;
using System.Drawing;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class BindEmailDialog : Form
    {
        private readonly AppState _state;
        private readonly TextBox _email;
        private readonly TextBox _code;
        private readonly ModernButton _send;
        private readonly ModernButton _save;
        private readonly Label _status;
        private Timer _countdownTimer;
        private int _countdown;

        public Dictionary<string, object> User { get; private set; }

        public BindEmailDialog(AppState state, string currentEmail)
        {
            _state = state;
            Text = string.IsNullOrWhiteSpace(currentEmail) ? "绑定邮箱" : "更换邮箱";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(560, 376);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(26) };
            Label title = new Label
            {
                Text = string.IsNullOrWhiteSpace(currentEmail) ? "绑定登录邮箱" : "更换登录邮箱",
                Font = Theme.Font(17F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(26, 22)
            };
            Label sub = new Label
            {
                Text = "验证码会发送到新邮箱；验证成功后可用新邮箱登录和找回密码。",
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(28, 55)
            };
            Label emailLabel = new Label
            {
                Text = "新邮箱",
                Font = Theme.Font(8.8F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(28, 94)
            };
            _email = new PlaceholderBox
            {
                PlaceholderText = "you@example.com",
                Location = new Point(28, 117),
                Size = new Size(472, 34),
                Font = Theme.Font(9.4F),
                Text = currentEmail ?? "",
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            Label codeLabel = new Label
            {
                Text = "邮箱验证码",
                Font = Theme.Font(8.8F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(28, 170)
            };
            _code = new PlaceholderBox
            {
                PlaceholderText = "6 位数字验证码",
                Location = new Point(28, 193),
                Size = new Size(310, 34),
                MaxLength = 6,
                Font = Theme.Font(9.4F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            _send = new ModernButton
            {
                Text = "发送验证码",
                Location = new Point(348, 193),
                Size = new Size(152, 34),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            _send.Tag = _send.BackColor;
            _send.Click += async (s, e) => await SendCodeAsync();
            _status = new Label
            {
                Text = "",
                ForeColor = Theme.Muted,
                Font = Theme.Font(8.5F),
                AutoSize = false,
                Size = new Size(472, 44),
                Location = new Point(28, 244)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(304, 300),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            _save = new ModernButton
            {
                Text = string.IsNullOrWhiteSpace(currentEmail) ? "确认绑定" : "确认更换",
                Size = new Size(112, 38),
                Location = new Point(400, 300)
            };
            _save.Tag = _save.BackColor;
            _save.Click += async (s, e) => await SaveAsync();

            card.Controls.AddRange(new Control[] {
                title, sub, emailLabel, _email, codeLabel, _code, _send, _status, cancel, _save
            });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = _save;
            CancelButton = cancel;
            FormClosed += (s, e) => StopCountdown();
        }

        private async Task SendCodeAsync()
        {
            string email = (_email.Text ?? "").Trim();
            if (!Regex.IsMatch(email, @"^[^\s@]+@[^\s@]+\.[^\s@]+$"))
            {
                _status.ForeColor = Theme.Danger;
                _status.Text = "请输入正确的邮箱地址。";
                return;
            }
            _send.Enabled = false;
            _send.Text = "发送中…";
            _status.ForeColor = Theme.Muted;
            _status.Text = "正在发送验证码…";
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync("/auth/send-code", new Dictionary<string, object>
                {
                    { "email", email },
                    { "purpose", "bind" }
                });
                string devCode = JsonUtil.Str(result, "dev_code");
                if (!string.IsNullOrWhiteSpace(devCode))
                {
                    _code.Text = devCode;
                    _status.ForeColor = Theme.PrimaryDark;
                    _status.Text = "开发模式验证码已自动填入。";
                }
                else
                {
                    _status.ForeColor = Theme.PrimaryDark;
                    _status.Text = "验证码已发送，10 分钟内有效。";
                }
                StartCountdown();
            }
            catch (Exception ex)
            {
                _status.ForeColor = Theme.Danger;
                _status.Text = ex.Message;
                _send.Enabled = true;
                _send.Text = "发送验证码";
            }
        }

        private async Task SaveAsync()
        {
            string email = (_email.Text ?? "").Trim();
            string code = (_code.Text ?? "").Trim();
            if (!Regex.IsMatch(email, @"^[^\s@]+@[^\s@]+\.[^\s@]+$"))
            {
                _status.ForeColor = Theme.Danger;
                _status.Text = "请输入正确的邮箱地址。";
                return;
            }
            if (!Regex.IsMatch(code, @"^\d{6}$"))
            {
                _status.ForeColor = Theme.Danger;
                _status.Text = "请输入 6 位数字验证码。";
                return;
            }
            _save.Enabled = false;
            _save.Text = "保存中…";
            _status.ForeColor = Theme.Muted;
            _status.Text = "正在验证并保存新邮箱…";
            try
            {
                Dictionary<string, object> result = await _state.Api.PutObjectAsync("/auth/email", new Dictionary<string, object>
                {
                    { "email", email },
                    { "code", code }
                });
                User = JsonUtil.Dict(result, "user");
                DialogResult = DialogResult.OK;
                Close();
            }
            catch (Exception ex)
            {
                _status.ForeColor = Theme.Danger;
                _status.Text = ex.Message;
            }
            finally
            {
                _save.Enabled = true;
                _save.Text = "确认保存";
            }
        }

        private void StartCountdown()
        {
            StopCountdown();
            _countdown = 60;
            _send.Enabled = false;
            _send.Text = _countdown + " 秒后重发";
            _countdownTimer = new Timer { Interval = 1000 };
            _countdownTimer.Tick += (s, e) =>
            {
                _countdown--;
                if (_countdown <= 0)
                {
                    StopCountdown();
                    _send.Enabled = true;
                    _send.Text = "发送验证码";
                    return;
                }
                _send.Text = _countdown + " 秒后重发";
            };
            _countdownTimer.Start();
        }

        private void StopCountdown()
        {
            if (_countdownTimer == null) return;
            _countdownTimer.Stop();
            _countdownTimer.Dispose();
            _countdownTimer = null;
        }
    }
}
