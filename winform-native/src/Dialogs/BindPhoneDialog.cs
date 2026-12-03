using System;
using System.Collections.Generic;
using System.Drawing;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class BindPhoneDialog : Form
    {
        private readonly AppState _state;
        private readonly TextBox _phone;
        private readonly Label _status;
        private readonly ModernButton _save;

        public Dictionary<string, object> User { get; private set; }

        public BindPhoneDialog(AppState state, string currentPhone)
        {
            _state = state;
            Text = string.IsNullOrWhiteSpace(currentPhone) ? "绑定手机号" : "更换手机号";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(500, 292);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(26) };
            Label title = new Label
            {
                Text = string.IsNullOrWhiteSpace(currentPhone) ? "绑定手机号" : "更换手机号",
                Font = Theme.Font(17F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(26, 22)
            };
            Label sub = new Label
            {
                Text = "当前仅校验 11 位大陆手机号格式，暂不发送短信验证码。",
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(28, 55)
            };
            _phone = new PlaceholderBox
            {
                PlaceholderText = "11 位大陆手机号，例如 13800138000",
                Location = new Point(28, 100),
                Size = new Size(412, 34),
                MaxLength = 11,
                Font = Theme.Font(9.4F),
                Text = currentPhone ?? "",
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            _status = new Label
            {
                Text = "留空保存即解绑手机号。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = false,
                Size = new Size(412, 34),
                Location = new Point(28, 146)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(244, 216),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            _save = new ModernButton
            {
                Text = "保存",
                Size = new Size(108, 38),
                Location = new Point(340, 216)
            };
            _save.Tag = _save.BackColor;
            _save.Click += async (s, e) => await SaveAsync();

            card.Controls.AddRange(new Control[] { title, sub, _phone, _status, cancel, _save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = _save;
            CancelButton = cancel;
        }

        private async Task SaveAsync()
        {
            string phone = (_phone.Text ?? "").Trim();
            if (!string.IsNullOrWhiteSpace(phone) && !Regex.IsMatch(phone, @"^1\d{10}$"))
            {
                _status.ForeColor = Theme.Danger;
                _status.Text = "请输入 11 位大陆手机号，或留空解绑。";
                return;
            }
            _save.Enabled = false;
            _save.Text = "保存中…";
            _status.ForeColor = Theme.Muted;
            _status.Text = "正在同步手机号…";
            try
            {
                Dictionary<string, object> result = await _state.Api.PutObjectAsync("/auth/phone", new Dictionary<string, object>
                {
                    { "phone", phone }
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
                _save.Text = "保存";
            }
        }
    }
}
