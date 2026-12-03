using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class RoleEditorDialog : Form
    {
        private static readonly string[,] Permissions = new string[,]
        {
            { "task", "任务管理" },
            { "progress", "进度汇报" },
            { "message", "发送消息" },
            { "file_upload", "上传资料" },
            { "file_delete", "删除资料" },
            { "device", "设备管理" },
            { "device_approve", "预约审批" },
            { "attendance", "考勤管理" },
            { "member", "成员管理" },
            { "role", "角色管理" },
            { "team", "小组设置" }
        };

        private readonly TextBox _name;
        private readonly NumericUpDown _level;
        private readonly CheckedListBox _perms;
        private readonly Dictionary<string, object> _existing;

        public int RoleId { get { return _existing == null ? 0 : JsonUtil.Int(_existing, "id"); } }
        public string RoleName { get { return _name.Text.Trim(); } }
        public int RoleLevel { get { return (int)_level.Value; } }
        public List<string> SelectedPermissions
        {
            get
            {
                List<string> rows = new List<string>();
                for (int i = 0; i < _perms.Items.Count; i++)
                    if (_perms.GetItemChecked(i)) rows.Add(Permissions[i, 0]);
                return rows;
            }
        }

        public RoleEditorDialog() : this(null)
        {
        }

        public RoleEditorDialog(Dictionary<string, object> existing)
        {
            _existing = existing;
            bool edit = existing != null;
            Text = edit ? "编辑小组角色" : "新建小组角色";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(540, 520);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = edit ? "编辑自定义角色" : "创建自定义角色", Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "按职责勾选权限；组长始终拥有全部管理权。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 51) };
            Label n = new Label { Text = "角色名称", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 83) };
            _name = new PlaceholderBox
            {
                PlaceholderText = "例如：电控、视觉、机械结构",
                Location = new Point(26, 106),
                Size = new Size(330, 34),
                Font = Theme.Font(9.2F),
                Text = edit ? JsonUtil.Str(existing, "name") : ""
            };
            Label l = new Label { Text = "层级", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(378, 83) };
            _level = new NumericUpDown
            {
                Minimum = 0,
                Maximum = 100,
                Value = edit ? JsonUtil.Int(existing, "level") : 1,
                Location = new Point(378, 106),
                Size = new Size(118, 34),
                Font = Theme.Font(9F)
            };
            Label p = new Label { Text = "权限", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 157) };
            _perms = new CheckedListBox { Location = new Point(26, 180), Size = new Size(470, 230), CheckOnClick = true, Font = Theme.Font(9F), BorderStyle = BorderStyle.FixedSingle };
            for (int i = 0; i < Permissions.GetLength(0); i++) _perms.Items.Add(Permissions[i, 1], false);
            if (edit)
            {
                List<string> selected = JsonUtil.Strings(existing, "permissions");
                for (int i = 0; i < Permissions.GetLength(0); i++)
                    _perms.SetItemChecked(i, selected.Contains(Permissions[i, 0]));
            }
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(90, 38),
                Location = new Point(306, 438),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = edit ? "保存角色" : "创建角色", Size = new Size(110, 38), Location = new Point(406, 438) };
            save.Tag = save.BackColor;
            save.Click += (s, e) => {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("请填写角色名称。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, n, _name, l, _level, p, _perms, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }
    }
}
