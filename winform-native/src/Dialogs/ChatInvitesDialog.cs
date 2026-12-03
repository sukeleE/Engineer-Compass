using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ChatInvitesDialog : Form
    {
        private readonly DataGridView _grid;

        public Dictionary<string, object> SelectedInvite { get; private set; }
        public bool Accepted { get; private set; }

        public ChatInvitesDialog(List<Dictionary<string, object>> invites)
        {
            Text = "群聊邀请";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(640, 440);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "待处理群聊邀请",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = "接受后即可进入群聊；拒绝会关闭这条邀请。",
                Font = Theme.Font(8.6F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            _grid = new DataGridView
            {
                Location = new Point(26, 84),
                Size = new Size(564, 254),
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
                Font = Theme.Font(9F)
            };
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "group", HeaderText = "群聊", FillWeight = 34 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "team", HeaderText = "小组", FillWeight = 30 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "inviter", HeaderText = "邀请人", FillWeight = 22 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "time", HeaderText = "时间", FillWeight = 24 });
            foreach (Dictionary<string, object> invite in invites)
            {
                int idx = _grid.Rows.Add(
                    JsonUtil.Str(invite, "group_name") + (JsonUtil.Str(invite, "visibility") == "private" ? "（私有）" : ""),
                    JsonUtil.Str(invite, "team_name"),
                    JsonUtil.Str(invite, "inviter_name"),
                    JsonUtil.Str(invite, "create_time"));
                _grid.Rows[idx].Tag = invite;
            }
            ModernButton cancel = new ModernButton
            {
                Text = "关闭",
                Size = new Size(88, 36),
                Location = new Point(290, 358),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton reject = new ModernButton
            {
                Text = "拒绝",
                Size = new Size(80, 36),
                Location = new Point(386, 358),
                BackColor = Theme.Surface,
                ForeColor = Theme.Danger,
                HoverColor = Theme.DangerSoft,
                BorderColor = Theme.Border
            };
            reject.Tag = reject.BackColor;
            reject.Click += (s, e) => Choose(false);
            ModernButton accept = new ModernButton
            {
                Text = "接受邀请",
                Size = new Size(96, 36),
                Location = new Point(474, 358)
            };
            accept.Tag = accept.BackColor;
            accept.Click += (s, e) => Choose(true);
            card.Controls.AddRange(new Control[] { title, sub, _grid, cancel, reject, accept });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = accept;
            CancelButton = cancel;
        }

        private void Choose(bool accepted)
        {
            if (_grid.SelectedRows.Count == 0)
            {
                MessageBox.Show("请先选择一条群聊邀请。", "未选择邀请", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            SelectedInvite = _grid.SelectedRows[0].Tag as Dictionary<string, object>;
            Accepted = accepted;
            DialogResult = DialogResult.OK;
            Close();
        }
    }
}
