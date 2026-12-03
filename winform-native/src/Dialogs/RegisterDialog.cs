using System;
using System.Collections.Generic;
using System.Drawing;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class RegisterDialog : Form
    {
        private readonly AppState _state;
        private readonly TextBox _email;
        private readonly TextBox _nickname;
        private readonly TextBox _password;
        private readonly TextBox _confirm;
        private readonly Label _error;
        private readonly ModernButton _save;

        public string Token { get; private set; }
        public Dictionary<string, object> User { get; private set; }

        public RegisterDialog(AppState state)
        {
            _state = state;
            Text = "注册账号";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(520, 520);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(26) };
            Label title = new Label { Text = "创建 Engineer-Compass 账号", Font = Theme.Font(17F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 22) };
            Label sub = new Label { Text = "注册后可在网站、小程序和桌面端同步使用。", Font = Theme.Font(8.8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(28, 55) };
            _email = Field(card, "邮箱", 92, 440);
            _nickname = Field(card, "昵称（选填）", 166, 440);
            _password = Field(card, "密码（6-64 位）", 240, 440, true);
            _confirm = Field(card, "确认密码", 314, 440, true);
            _error = new Label { Text = "", ForeColor = Theme.Danger, Font = Theme.Font(8.4F), AutoSize = false, Size = new Size(440, 34), Location = new Point(28, 389) };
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
            _save = new ModernButton { Text = "注册并登录", Size = new Size(126, 38), Location = new Point(366, 438) };
            _save.Tag = _save.BackColor;
            _save.Click += async (s, e) => await RegisterAsync();

            card.Controls.AddRange(new Control[] { title, sub, _error, cancel, _save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = _save;
            CancelButton = cancel;
        }

        private TextBox Field(Control card, string label, int top, int width, bool password = false)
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
            card.Controls.Add(l);
            card.Controls.Add(box);
            return box;
        }

        private async Task RegisterAsync()
        {
            _error.Text = "";
            string email = _email.Text.Trim();
            if (!Regex.IsMatch(email, @"^[^\s@]+@[^\s@]+\.[^\s@]+$"))
            {
                _error.Text = "请输入正确的邮箱地址。";
                return;
            }
            if (_password.Text.Length < 6 || _password.Text.Length > 64)
            {
                _error.Text = "密码长度需为 6-64 位。";
                return;
            }
            if (_password.Text != _confirm.Text)
            {
                _error.Text = "两次输入的密码不一致。";
                return;
            }
            _save.Enabled = false;
            _save.Text = "正在注册…";
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync("/auth/register", new Dictionary<string, object>
                {
                    { "email", email },
                    { "password", _password.Text },
                    { "nickname", _nickname.Text.Trim() }
                });
                Token = JsonUtil.Str(result, "token");
                User = JsonUtil.Dict(result, "user");
                if (string.IsNullOrWhiteSpace(Token)) throw new Exception("注册响应缺少登录令牌。");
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
                _save.Text = "注册并登录";
            }
        }
    }
}
