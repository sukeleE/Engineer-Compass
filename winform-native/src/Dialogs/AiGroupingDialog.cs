using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class AiGroupingDialog : Form
    {
        public bool ApplyRequested { get; private set; }

        public AiGroupingDialog(List<Dictionary<string, object>> assignments)
        {
            Text = "AI 智能分组建议";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(680, 520);
            MinimumSize = new Size(600, 440);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 78, Padding = new Padding(24, 16, 24, 8) };
            Label title = new Label
            {
                Text = "AI 智能分组建议",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 16)
            };
            Label sub = new Label
            {
                Text = "仅展示建议，点击“应用分组”后才会修改成员角色。",
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 48)
            };
            header.Controls.Add(title);
            header.Controls.Add(sub);

            DataGridView grid = new DataGridView
            {
                Dock = DockStyle.Fill,
                BackgroundColor = Theme.Surface,
                BorderStyle = BorderStyle.None,
                ReadOnly = true,
                AllowUserToAddRows = false,
                AllowUserToDeleteRows = false,
                AllowUserToResizeRows = false,
                RowHeadersVisible = false,
                AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill,
                SelectionMode = DataGridViewSelectionMode.FullRowSelect,
                MultiSelect = false,
                CellBorderStyle = DataGridViewCellBorderStyle.SingleHorizontal,
                ColumnHeadersBorderStyle = DataGridViewHeaderBorderStyle.None,
                GridColor = Theme.Border,
                EnableHeadersVisualStyles = false,
                Font = Theme.Font(9F),
                RowTemplate = { Height = 42 }
            };
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "member", HeaderText = "成员", FillWeight = 30 });
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "current", HeaderText = "当前角色", FillWeight = 30 });
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "suggest", HeaderText = "建议角色", FillWeight = 30 });
            foreach (Dictionary<string, object> row in assignments)
            {
                grid.Rows.Add(
                    FirstNonEmpty(JsonUtil.Str(row, "nickname"), "成员"),
                    FirstNonEmpty(JsonUtil.Str(row, "current_role"), "无角色"),
                    JsonUtil.Str(row, "suggest_role"));
            }
            grid.ColumnHeadersDefaultCellStyle.BackColor = Theme.Surface;
            grid.ColumnHeadersDefaultCellStyle.ForeColor = Theme.Muted;
            grid.ColumnHeadersDefaultCellStyle.Font = Theme.Font(8F, FontStyle.Bold);
            grid.ColumnHeadersHeight = 36;
            grid.DefaultCellStyle.BackColor = Theme.Surface;
            grid.DefaultCellStyle.ForeColor = Theme.Text;
            grid.DefaultCellStyle.SelectionBackColor = Theme.PrimarySoft;
            grid.DefaultCellStyle.SelectionForeColor = Theme.PrimaryDark;

            Panel footer = new Panel { Dock = DockStyle.Bottom, Height = 66, Padding = new Padding(20, 14, 20, 12) };
            ModernButton cancel = new ModernButton
            {
                Text = "关闭",
                Size = new Size(84, 38),
                Location = new Point(438, 14),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton apply = new ModernButton
            {
                Text = "应用分组",
                Size = new Size(104, 38),
                Location = new Point(530, 14),
                Anchor = AnchorStyles.Top | AnchorStyles.Right
            };
            apply.Tag = apply.BackColor;
            apply.Click += (s, e) =>
            {
                ApplyRequested = true;
                DialogResult = DialogResult.OK;
                Close();
            };
            footer.Resize += (s, e) =>
            {
                apply.Left = footer.ClientSize.Width - apply.Width - 20;
                cancel.Left = apply.Left - cancel.Width - 8;
            };
            footer.Controls.Add(cancel);
            footer.Controls.Add(apply);
            Controls.Add(grid);
            Controls.Add(footer);
            Controls.Add(header);
            AcceptButton = apply;
            CancelButton = cancel;
        }

        private static string FirstNonEmpty(params string[] values)
        {
            foreach (string value in values) if (!string.IsNullOrWhiteSpace(value)) return value;
            return "";
        }
    }
}
