using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ChangePasswordDialog : Form
    {
        private readonly AppState _state;
        private readonly TextBox _oldPassword;
        private readonly TextBox _newPassword;
        private readonly TextBox _confirmPassword;
        private readonly Label _error;
        private readonly ModernButton _save;
        private RoundedPanel _card;

        public ChangePasswordDialog(AppState state)
        {
            _state = state;
            Text = "修改密码";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(520, 430);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(26) };
            _card = card;
            Label title = new Label { Text = "修改登录密码", Font = Theme.Font(17F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 22) };
            Label sub = new Label { Text = "修改后，网页端和小程序会同时使用新密码。", Font = Theme.Font(8.8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(28, 55) };
            _oldPassword = Field("当前密码", 92);
            _newPassword = Field("新密码（6-64 位）", 164);
            _confirmPassword = Field("再次输入新密码", 236);
            _error = new Label
            {
                Text = "",
                ForeColor = Theme.Danger,
                AutoSize = false,
                Size = new Size(440, 34),
                Location = new Point(28, 303),
                Font = Theme.Font(8.4F)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(278, 352),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            _save = new ModernButton { Text = "保存新密码", Size = new Size(118, 38), Location = new Point(374, 352) };
            _save.Tag = _save.BackColor;
            _save.Click += async (s, e) => await SaveAsync();

            card.Controls.AddRange(new Control[] { title, sub, _oldPassword, _newPassword, _confirmPassword, _error, cancel, _save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = _save;
            CancelButton = cancel;
        }

        private TextBox Field(string label, int top)
        {
            Label l = new Label { Text = label, AutoSize = true, ForeColor = Theme.Text, Font = Theme.Font(8.8F, FontStyle.Bold), Location = new Point(28, top) };
            TextBox box = new TextBox
            {
                UseSystemPasswordChar = true,
                Font = Theme.Font(9.6F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Location = new Point(28, top + 23),
                Size = new Size(440, 34)
            };
            _card.Controls.Add(l);
            return box;
        }

        private async Task SaveAsync()
        {
            _error.Text = "";
            string oldPassword = _oldPassword.Text;
            string newPassword = _newPassword.Text;
            if (string.IsNullOrWhiteSpace(oldPassword))
            {
                _error.Text = "请输入当前密码。";
                return;
            }
            if (newPassword.Length < 6 || newPassword.Length > 64)
            {
                _error.Text = "新密码长度需为 6-64 位。";
                return;
            }
            if (newPassword != _confirmPassword.Text)
            {
                _error.Text = "两次输入的新密码不一致。";
                return;
            }
            _save.Enabled = false;
            _save.Text = "正在保存…";
            try
            {
                await _state.Api.PostObjectAsync("/auth/change-password", new Dictionary<string, object>
                {
                    { "old_password", oldPassword },
                    { "new_password", newPassword }
                });
                MessageBox.Show("密码已更新。", "保存成功", MessageBoxButtons.OK, MessageBoxIcon.Information);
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
                _save.Text = "保存新密码";
            }
        }
    }
}
