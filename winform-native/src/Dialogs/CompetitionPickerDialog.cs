using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CompetitionPickerDialog : Form
    {
        private readonly ComboBox _competitions;

        public int CompetitionId
        {
            get
            {
                CompetitionItem item = _competitions.SelectedItem as CompetitionItem;
                return item == null ? 0 : item.Id;
            }
        }

        public CompetitionPickerDialog(List<Dictionary<string, object>> rows)
        {
            Text = "选择竞赛";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(560, 300);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "生成小组 AI 备赛计划",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 22)
            };
            Label sub = new Label
            {
                Text = "AI 会按现有角色/部门拆分阶段任务，公共任务归入“通用”。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 55)
            };
            _competitions = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(26, 104),
                Size = new Size(490, 34),
                Font = Theme.Font(9.2F)
            };
            foreach (Dictionary<string, object> row in rows)
            {
                _competitions.Items.Add(new CompetitionItem(JsonUtil.Int(row, "id"), JsonUtil.Str(row, "name")));
            }
            if (_competitions.Items.Count > 0) _competitions.SelectedIndex = 0;
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(332, 222),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton generate = new ModernButton
            {
                Text = "生成计划",
                Size = new Size(96, 38),
                Location = new Point(420, 222)
            };
            generate.Tag = generate.BackColor;
            generate.Click += (s, e) =>
            {
                if (CompetitionId <= 0)
                {
                    MessageBox.Show("请选择竞赛。", "未选择竞赛", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, _competitions, cancel, generate });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = generate;
            CancelButton = cancel;
        }

        private sealed class CompetitionItem
        {
            public int Id { get; private set; }
            private readonly string _name;
            public CompetitionItem(int id, string name) { Id = id; _name = name; }
            public override string ToString() { return _name; }
        }
    }
}
