using System;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CreatePurchaseEventDialog : Form
    {
        private readonly TextBox _name;
        private readonly ComboBox _kind;
        private readonly TextBox _desc;
        public string EventName { get { return _name.Text.Trim(); } }
        public string EventKind { get { return Convert.ToString(_kind.SelectedItem); } }
        public string EventDescription { get { return _desc.Text.Trim(); } }

        public CreatePurchaseEventDialog()
        {
            Text = "新建采购档案";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(500, 390);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;
            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "新建比赛 / 项目档案", Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "建档后你会自动成为该档案负责人。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 51) };
            Label n = new Label { Text = "档案名称", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 84) };
            _name = new PlaceholderBox { PlaceholderText = "例如：2027 全国大学生电子设计竞赛", Location = new Point(26, 107), Size = new Size(430, 34), Font = Theme.Font(9.2F) };
            Label k = new Label { Text = "档案类型", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 155) };
            _kind = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(26, 178), Size = new Size(180, 34), Font = Theme.Font(9F) };
            _kind.Items.AddRange(new object[] { "比赛", "项目", "实验室", "其他" });
            _kind.SelectedIndex = 0;
            Label d = new Label { Text = "说明", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 226) };
            _desc = new TextBox { Multiline = true, Location = new Point(26, 249), Size = new Size(430, 56), Font = Theme.Font(9F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface, MaxLength = 500 };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 36),
                Location = new Point(264, 326),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "创建档案", Size = new Size(104, 36), Location = new Point(358, 326) };
            save.Tag = save.BackColor;
            save.Click += (s, e) => {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("请填写档案名称。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, n, _name, k, _kind, d, _desc, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }
    }
}
