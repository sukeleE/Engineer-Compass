using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ReportReviewDialog : Form
    {
        private readonly NumericUpDown _score;
        private readonly TextBox _review;
        private readonly CheckBox _featured;

        public int Score { get { return (int)_score.Value; } }
        public string ReviewText { get { return _review.Text.Trim(); } }
        public int Featured { get { return _featured.Checked ? 1 : 0; } }

        public ReportReviewDialog(Dictionary<string, object> report)
        {
            Text = "评价汇报";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(560, 410);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "评价周期汇报",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = FirstNonEmpty(JsonUtil.Str(report, "nickname"), "成员") + " · "
                    + FirstNonEmpty(JsonUtil.Str(report, "schedule_title"), "周期汇报"),
                Font = Theme.Font(8.6F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            Label scoreLabel = LabelAt("评分（1-5 星）", 26, 86);
            _score = new NumericUpDown
            {
                Location = new Point(26, 109),
                Size = new Size(120, 34),
                Minimum = 1,
                Maximum = 5,
                Value = Math.Max(1, JsonUtil.Int(report, "score", 3)),
                Font = Theme.Font(9F)
            };
            _featured = new CheckBox
            {
                Text = "选为优秀汇报",
                Location = new Point(174, 113),
                AutoSize = true,
                Font = Theme.Font(9F),
                ForeColor = Theme.Text,
                Checked = JsonUtil.Bool(report, "featured")
            };
            Label reviewLabel = LabelAt("评语", 26, 157);
            _review = new TextBox
            {
                Multiline = true,
                Location = new Point(26, 180),
                Size = new Size(490, 105),
                MaxLength = 500,
                Font = Theme.Font(9.2F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White,
                Text = JsonUtil.Str(report, "review")
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(332, 326),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton
            {
                Text = "保存评价",
                Size = new Size(96, 38),
                Location = new Point(420, 326)
            };
            save.Tag = save.BackColor;
            save.Click += (s, e) => { DialogResult = DialogResult.OK; Close(); };
            card.Controls.AddRange(new Control[] { title, sub, scoreLabel, _score, _featured, reviewLabel, _review, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }

        private static Label LabelAt(string text, int x, int y)
        {
            return new Label { Text = text, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }

        private static string FirstNonEmpty(params string[] values)
        {
            foreach (string value in values) if (!string.IsNullOrWhiteSpace(value)) return value;
            return "";
        }
    }
}
