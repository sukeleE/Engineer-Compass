using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CreateSharePostDialog : Form
    {
        private readonly TextBox _title;
        private readonly TextBox _summary;
        private readonly TextBox _content;
        private readonly TextBox _tags;
        private readonly CheckBox _public;

        public string TitleText { get { return _title.Text.Trim(); } }
        public string Summary { get { return _summary.Text.Trim(); } }
        public string Content { get { return _content.Text.Trim(); } }
        public string Tags { get { return _tags.Text.Trim(); } }
        public bool IsPublic { get { return _public.Checked; } }

        public CreateSharePostDialog()
        {
            Text = "发布资源";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(680, 690);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(26) };
            Label title = new Label { Text = "发布新的项目资源", Font = Theme.Font(17F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 20) };
            Label sub = new Label { Text = "支持经验、教程、项目说明和资料索引。", Font = Theme.Font(8.8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(28, 53) };
            _title = Field(card, "标题", 84, 600);
            _summary = Field(card, "摘要", 158, 600);
            Label contentLabel = new Label { Text = "正文", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(28, 232) };
            _content = new TextBox
            {
                Multiline = true,
                ScrollBars = ScrollBars.Vertical,
                Location = new Point(28, 255),
                Size = new Size(600, 246),
                Font = Theme.Font(9.4F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            _tags = Field(card, "标签（用逗号分隔）", 520, 420);
            _public = new CheckBox
            {
                Text = "公开发布到资源社区",
                Checked = true,
                AutoSize = true,
                Font = Theme.Font(9F),
                ForeColor = Theme.Text,
                Location = new Point(28, 593)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(438, 628),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "发布资源", Size = new Size(102, 38), Location = new Point(526, 628) };
            save.Tag = save.BackColor;
            save.Click += (s, e) => {
                if (string.IsNullOrWhiteSpace(_title.Text))
                {
                    MessageBox.Show("请填写资源标题。", "需要标题", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (string.IsNullOrWhiteSpace(_content.Text))
                {
                    MessageBox.Show("请填写正文内容。", "需要正文", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, contentLabel, _content, _public, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }

        private TextBox Field(Control card, string label, int top, int width)
        {
            Label l = new Label { Text = label, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(28, top) };
            TextBox box = new PlaceholderBox
            {
                PlaceholderText = label,
                Location = new Point(28, top + 23),
                Size = new Size(width, 34),
                Font = Theme.Font(9.4F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            card.Controls.Add(l);
            card.Controls.Add(box);
            return box;
        }
    }
}
