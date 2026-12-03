using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CreateResourceDialog : Form
    {
        private readonly ComboBox _kind;
        private readonly TextBox _name;
        private readonly TextBox _spec;
        private readonly TextBox _location;
        private readonly NumericUpDown _capacity;
        private readonly NumericUpDown _quantity;
        private readonly TextBox _unit;
        private readonly ComboBox _usage;
        private readonly ComboBox _approval;
        private readonly Label _capacityLabel;
        private readonly Label _quantityLabel;
        private readonly Label _unitLabel;
        private readonly Label _usageLabel;
        private RoundedPanel _card;

        public string Kind { get { return _kind.SelectedIndex == 0 ? "space" : "item"; } }
        public string NameText { get { return _name.Text.Trim(); } }
        public string Spec { get { return _spec.Text.Trim(); } }
        public string LocationText { get { return _location.Text.Trim(); } }
        public int Capacity { get { return (int)_capacity.Value; } }
        public int Quantity { get { return (int)_quantity.Value; } }
        public string Unit { get { return _unit.Text.Trim(); } }
        public string UsageKind { get { return _usage.SelectedIndex == 1 ? "consumable" : "tool"; } }
        public string ApprovalMode { get { return _approval.SelectedIndex == 1 ? "first_come" : "approval"; } }

        public CreateResourceDialog()
        {
            Text = "新增资源";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(620, 580);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            _card = card;
            Label title = new Label { Text = "新增预约资源", Font = Theme.Font(17F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "支持空间资源与物品库存两类台账。", Font = Theme.Font(8.7F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 53) };
            Label kindLabel = new Label { Text = "资源类型", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 84) };
            _kind = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(26, 107), Size = new Size(160, 34), Font = Theme.Font(9F) };
            _kind.Items.AddRange(new object[] { "空间 / 教室", "物品 / 设备" });
            _kind.SelectedIndex = 0;
            _kind.SelectedIndexChanged += (s, e) => ToggleKind();
            _name = Field(card, "资源名称", 214, 260, 160);
            _spec = Field(card, "规格 / 型号", 214, 380, 180);
            _location = Field(card, "位置", 288, 260, 108);
            _capacityLabel = LabelAt("可容纳人数", 288, 380);
            _capacity = NumberAt(380, 311, 108, 1, 9999, 1);
            _quantityLabel = LabelAt("库存数量", 288, 380);
            _quantity = NumberAt(380, 311, 108, 1, 9999, 1);
            _unitLabel = LabelAt("单位", 506, 288);
            _unit = new PlaceholderBox { PlaceholderText = "个", Location = new Point(506, 311), Size = new Size(100, 34), Font = Theme.Font(9F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface };
            _usageLabel = LabelAt("用途类型", 26, 368);
            _usage = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(26, 391), Size = new Size(190, 34), Font = Theme.Font(9F) };
            _usage.Items.AddRange(new object[] { "可借还工具", "一次性耗材" });
            _usage.SelectedIndex = 0;
            Label approvalLabel = LabelAt("审批方式", 234, 368);
            _approval = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(234, 391), Size = new Size(190, 34), Font = Theme.Font(9F) };
            _approval.Items.AddRange(new object[] { "负责人审批", "先到先得" });
            _approval.SelectedIndex = 0;

            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(366, 506),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "保存资源", Size = new Size(102, 38), Location = new Point(454, 506) };
            save.Tag = save.BackColor;
            save.Click += (s, e) => {
                if (string.IsNullOrWhiteSpace(_name.Text))
                {
                    MessageBox.Show("请填写资源名称。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] {
                title, sub, kindLabel, _kind, approvalLabel, _approval, cancel, save
            });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
            ToggleKind();
        }

        private TextBox Field(Control card, string label, int top, int x, int width)
        {
            Label l = LabelAt(label, x, top);
            TextBox box = new PlaceholderBox { PlaceholderText = label, Location = new Point(x, top + 23), Size = new Size(width, 34), Font = Theme.Font(9.2F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface };
            card.Controls.Add(box);
            return box;
        }

        private Label LabelAt(string text, int x, int top)
        {
            Label l = new Label { Text = text, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, top) };
            _card.Controls.Add(l);
            return l;
        }

        private NumericUpDown NumberAt(int x, int top, int width, int min, int max, int value)
        {
            NumericUpDown n = new NumericUpDown { Location = new Point(x, top), Size = new Size(width, 34), Minimum = min, Maximum = max, Value = value, Font = Theme.Font(9F) };
            _card.Controls.Add(n);
            return n;
        }

        private void ToggleKind()
        {
            bool space = _kind.SelectedIndex == 0;
            _capacity.Visible = space;
            _capacityLabel.Visible = space;
            _quantity.Visible = !space;
            _quantityLabel.Visible = !space;
            _unit.Visible = !space;
            _unitLabel.Visible = !space;
            _usage.Visible = !space;
            _usageLabel.Visible = !space;
        }
    }
}
