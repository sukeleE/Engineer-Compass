using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class EditBookingResourceDialog : Form
    {
        private readonly bool _isSpace;
        private readonly TextBox _name;
        private readonly TextBox _spec;
        private readonly TextBox _location;
        private readonly NumericUpDown _stock;
        private readonly TextBox _unit;
        private readonly NumericUpDown _damaged;
        private readonly ComboBox _approval;
        private readonly ComboBox _usage;
        private readonly CheckBox _temporary;

        public string NameText { get { return _name.Text.Trim(); } }
        public string Spec { get { return _spec.Text.Trim(); } }
        public string LocationText { get { return _location.Text.Trim(); } }
        public int Stock { get { return (int)_stock.Value; } }
        public string Unit { get { return string.IsNullOrWhiteSpace(_unit.Text) ? "件" : _unit.Text.Trim(); } }
        public int Damaged { get { return (int)_damaged.Value; } }
        public string ApprovalMode { get { return _approval.SelectedIndex == 1 ? "first_come" : "approval"; } }
        public string UsageKind { get { return _usage.SelectedIndex == 1 ? "consumable" : "tool"; } }
        public int AllowTemporary { get { return _temporary.Checked ? 1 : 0; } }

        public EditBookingResourceDialog(Dictionary<string, object> resource)
        {
            _isSpace = JsonUtil.Bool(resource, "is_space");
            Text = "编辑预约资源";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(600, _isSpace ? 430 : 570);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "编辑" + (_isSpace ? "空间" : "物品"), Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "库存或容量不能低于当前占用/消耗数量。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 52) };
            Label n = LabelAt("名称", 26, 86);
            _name = new PlaceholderBox { Location = new Point(26, 109), Size = new Size(340, 34), Font = Theme.Font(9.2F), Text = JsonUtil.Str(resource, "name") };
            Label specLabel = LabelAt("规格", 386, 86);
            _spec = new PlaceholderBox { Location = new Point(386, 109), Size = new Size(160, 34), Font = Theme.Font(9.2F), Text = JsonUtil.Str(resource, "spec") };
            Label l = LabelAt("位置", 26, 157);
            _location = new PlaceholderBox { Location = new Point(26, 180), Size = new Size(340, 34), Font = Theme.Font(9.2F), Text = JsonUtil.Str(resource, "location") };
            Label stockLabel = LabelAt(_isSpace ? "容量" : "库存", 386, 157);
            _stock = new NumericUpDown { Location = new Point(386, 180), Size = new Size(160, 34), Minimum = 1, Maximum = 9999, Value = Math.Max(1, JsonUtil.Int(resource, _isSpace ? "capacity" : "quantity", 1)), Font = Theme.Font(9F) };
            Label unitLabel = LabelAt("单位", 26, 228);
            _unit = new PlaceholderBox { Location = new Point(26, 251), Size = new Size(120, 34), Font = Theme.Font(9F), Text = JsonUtil.Str(resource, "unit") };
            Label damagedLabel = LabelAt("损坏数量", 166, 228);
            _damaged = new NumericUpDown { Location = new Point(166, 251), Size = new Size(120, 34), Minimum = 0, Maximum = 9999, Value = Math.Max(0, JsonUtil.Int(resource, "damaged_qty")), Font = Theme.Font(9F) };
            Label a = LabelAt("审批方式", 306, 228);
            _approval = Combo(306, 251, 240);
            _approval.Items.Add("需负责人审批");
            _approval.Items.Add("先到先得");
            _approval.SelectedIndex = JsonUtil.Str(resource, "approve_mode") == "first_come" ? 1 : 0;
            Label u = LabelAt("用途类型", 26, 306);
            _usage = Combo(26, 329, 200);
            _usage.Items.Add("工具 · 需归还");
            _usage.Items.Add("一次性耗材");
            _usage.SelectedIndex = JsonUtil.Str(resource, "usage_kind") == "consumable" ? 1 : 0;
            _temporary = new CheckBox { Text = "允许临时借用", Location = new Point(250, 333), AutoSize = true, Font = Theme.Font(9F), Checked = JsonUtil.Bool(resource, "allow_temporary") };
            if (_isSpace)
            {
                _unit.Visible = false;
                unitLabel.Visible = false;
                _damaged.Visible = false;
                damagedLabel.Visible = false;
                _usage.Visible = false;
                u.Visible = false;
                _temporary.Visible = false;
            }
            ModernButton cancel = new ModernButton
            {
                Text = "取消", Size = new Size(88, 38), Location = new Point(364, _isSpace ? 350 : 490),
                BackColor = Theme.Surface, ForeColor = Theme.Muted, HoverColor = Theme.PrimarySoft, BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (sender, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "保存资源", Size = new Size(104, 38), Location = new Point(452, _isSpace ? 350 : 490) };
            save.Tag = save.BackColor;
            save.Click += (sender, e) =>
            {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("资源名称不能为空。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, n, _name, specLabel, _spec, l, _location, stockLabel, _stock, unitLabel, _unit, damagedLabel, _damaged, a, _approval, u, _usage, _temporary, cancel, save });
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

        private static ComboBox Combo(int x, int y, int width)
        {
            return new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(x, y), Size = new Size(width, 34), Font = Theme.Font(9F) };
        }
    }
}
