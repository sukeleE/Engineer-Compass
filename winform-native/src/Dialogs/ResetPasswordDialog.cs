using System;
using System.Collections.Generic;
using System.Drawing;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ResetPasswordDialog : Form
    {
        private readonly AppState _state;
        private readonly TextBox _email;
        private readonly TextBox _code;
        private readonly TextBox _password;
        private readonly TextBox _confirm;
        private readonly Label _error;
        private readonly ModernButton _send;
        private readonly ModernButton _save;
        private readonly Timer _timer;
        private RoundedPanel _card;
        private int _countdown;

        public string Email { get { return _email.Text.Trim(); } }

        public ResetPasswordDialog(AppState state, string email)
        {
            _state = state;
            Text = "重置密码";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(520, 520);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(26) };
            _card = card;
            Label title = new Label { Text = "找回登录密码", Font = Theme.Font(17F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 22) };
            Label sub = new Label { Text = "通过注册邮箱验证码重置密码。", Font = Theme.Font(8.8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(28, 55) };
            _email = Field("注册邮箱", 92, 440);
            _email.Text = email ?? "";
            _code = Field("6 位验证码", 166, 270);
            _send = new ModernButton
            {
                Text = "发送验证码",
                Size = new Size(156, 34),
                Location = new Point(312, 189),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            _send.Tag = _send.BackColor;
            _send.Click += async (s, e) => await SendCodeAsync();
            _password = Field("新密码（6-64 位）", 240, 440, true);
            _confirm = Field("再次输入新密码", 314, 440, true);
            _error = new Label { Text = "", ForeColor = Theme.Danger, Font = Theme.Font(8.4F), AutoSize = false, Size = new Size(440, 32), Location = new Point(28, 389) };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(278, 438),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            _save = new ModernButton { Text = "重置密码", Size = new Size(118, 38), Location = new Point(374, 438) };
            _save.Tag = _save.BackColor;
            _save.Click += async (s, e) => await ResetAsync();

            card.Controls.AddRange(new Control[] { title, sub, _email, _code, _send, _password, _confirm, _error, cancel, _save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = _save;
            CancelButton = cancel;
            _timer = new Timer { Interval = 1000 };
            _timer.Tick += (s, e) => {
                _countdown--;
                if (_countdown <= 0)
                {
                    _timer.Stop();
                    _send.Enabled = true;
                    _send.Text = "发送验证码";
                }
                else _send.Text = _countdown + " 秒后重发";
            };
            FormClosed += (s, e) => { _timer.Stop(); _timer.Dispose(); };
        }

        private TextBox Field(string label, int top, int width, bool password = false)
        {
            Label l = new Label { Text = label, AutoSize = true, ForeColor = Theme.Text, Font = Theme.Font(8.8F, FontStyle.Bold), Location = new Point(28, top) };
            TextBox box = new TextBox
            {
                UseSystemPasswordChar = password,
                Font = Theme.Font(9.6F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Location = new Point(28, top + 23),
                Size = new Size(width, 34)
            };
            _card.Controls.Add(l);
            return box;
        }

        private async Task SendCodeAsync()
        {
            string email = _email.Text.Trim();
            if (!Regex.IsMatch(email, @"^[^\s@]+@[^\s@]+\.[^\s@]+$"))
            {
                _error.Text = "请输入正确的邮箱地址。";
                return;
            }
            _send.Enabled = false;
            _send.Text = "正在发送…";
            _error.Text = "";
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync("/auth/send-code", new Dictionary<string, object>
                {
                    { "email", email },
                    { "purpose", "reset" }
                });
                string devCode = JsonUtil.Str(result, "dev_code");
                if (!string.IsNullOrWhiteSpace(devCode)) _code.Text = devCode;
                _countdown = 60;
                _send.Text = _countdown + " 秒后重发";
                _timer.Start();
            }
            catch (Exception ex)
            {
                _send.Enabled = true;
                _send.Text = "发送验证码";
                _error.Text = ex.Message;
            }
        }

        private async Task ResetAsync()
        {
            _error.Text = "";
            if (!Regex.IsMatch(_email.Text.Trim(), @"^[^\s@]+@[^\s@]+\.[^\s@]+$"))
            {
                _error.Text = "请输入正确的邮箱地址。";
                return;
            }
            if (!Regex.IsMatch(_code.Text.Trim(), @"^\d{6}$"))
            {
                _error.Text = "请输入 6 位数字验证码。";
                return;
            }
            if (_password.Text.Length < 6 || _password.Text.Length > 64)
            {
                _error.Text = "新密码长度需为 6-64 位。";
                return;
            }
            if (_password.Text != _confirm.Text)
            {
                _error.Text = "两次输入的新密码不一致。";
                return;
            }
            _save.Enabled = false;
            _save.Text = "正在重置…";
            try
            {
                await _state.Api.PostObjectAsync("/auth/reset-password", new Dictionary<string, object>
                {
                    { "email", _email.Text.Trim() },
                    { "code", _code.Text.Trim() },
                    { "new_password", _password.Text }
                });
                MessageBox.Show("密码已重置，请使用新密码登录。", "重置成功", MessageBoxButtons.OK, MessageBoxIcon.Information);
                DialogResult = DialogResult.OK;
                Close();
            }
            catch (Exception ex)
            {
                _error.Text = ex.Message;
            }
            finally
            {
                _save.Enabled = true;
                _save.Text = "重置密码";
            }
        }
    }
}
