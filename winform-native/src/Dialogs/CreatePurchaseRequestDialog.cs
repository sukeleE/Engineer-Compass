using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CreatePurchaseRequestDialog : Form
    {
        private readonly ComboBox _event;
        private readonly DataGridView _items;
        private readonly TextBox _remark;

        public int EventId { get { EventItem item = _event.SelectedItem as EventItem; return item == null ? 0 : item.Id; } }
        public string Remark { get { return _remark.Text.Trim(); } }

        private sealed class EventItem
        {
            public int Id { get; set; }
            public string Name { get; set; }
            public override string ToString() { return Name; }
        }

        public List<Dictionary<string, object>> Items
        {
            get
            {
                List<Dictionary<string, object>> rows = new List<Dictionary<string, object>>();
                foreach (DataGridViewRow row in _items.Rows)
                {
                    string name = Convert.ToString(row.Cells["name"].Value).Trim();
                    if (string.IsNullOrWhiteSpace(name)) continue;
                    double qty;
                    double price;
                    double.TryParse(Convert.ToString(row.Cells["qty"].Value), out qty);
                    double.TryParse(Convert.ToString(row.Cells["price"].Value), out price);
                    rows.Add(new Dictionary<string, object>
                    {
                        { "name", name },
                        { "spec", Convert.ToString(row.Cells["spec"].Value).Trim() },
                        { "qty", qty },
                        { "unit_price", price },
                        { "link", Convert.ToString(row.Cells["link"].Value).Trim() }
                    });
                }
                return rows;
            }
        }

        public CreatePurchaseRequestDialog(List<Dictionary<string, object>> events)
        {
            Text = "新建采购申请";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.Sizable;
            MinimumSize = new Size(780, 560);
            ClientSize = new Size(900, 640);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "提交物料采购申请", Font = Theme.Font(16F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "金额由服务器根据数量和单价计算，提交后进入审批流程。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 52) };
            Label e = new Label { Text = "比赛 / 项目档案", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 84) };
            _event = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(26, 107), Size = new Size(360, 34), Font = Theme.Font(9F) };
            foreach (Dictionary<string, object> row in events)
                _event.Items.Add(new EventItem { Id = JsonUtil.Int(row, "id"), Name = JsonUtil.Str(row, "name") });
            if (_event.Items.Count > 0) _event.SelectedIndex = 0;

            Label itemLabel = new Label { Text = "物料明细", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 158) };
            _items = new DataGridView
            {
                Location = new Point(26, 181),
                Size = new Size(848, 250),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right,
                BackgroundColor = Theme.Surface,
                BorderStyle = BorderStyle.FixedSingle,
                AllowUserToAddRows = true,
                AllowUserToDeleteRows = true,
                RowHeadersVisible = false,
                AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill,
                Font = Theme.Font(9F)
            };
            _items.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "物料名称*", FillWeight = 28 });
            _items.Columns.Add(new DataGridViewTextBoxColumn { Name = "spec", HeaderText = "规格", FillWeight = 22 });
            _items.Columns.Add(new DataGridViewTextBoxColumn { Name = "qty", HeaderText = "数量*", FillWeight = 10 });
            _items.Columns.Add(new DataGridViewTextBoxColumn { Name = "price", HeaderText = "单价*", FillWeight = 12 });
            _items.Columns.Add(new DataGridViewTextBoxColumn { Name = "link", HeaderText = "购买链接", FillWeight = 28 });
            _items.Rows.Add("STM32 开发板", "STM32F407", "2", "89.00", "https://example.com");

            Label remarkLabel = new Label { Text = "申请备注", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 450) };
            _remark = new TextBox { Multiline = true, Location = new Point(26, 473), Size = new Size(848, 72), Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right, Font = Theme.Font(9F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface, MaxLength = 300 };

            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(664, 570),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border,
                Anchor = AnchorStyles.Bottom | AnchorStyles.Right
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, ev) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "提交申请", Size = new Size(110, 38), Location = new Point(762, 570), Anchor = AnchorStyles.Bottom | AnchorStyles.Right };
            save.Tag = save.BackColor;
            save.Click += (s, ev) => {
                if (_event.SelectedItem == null)
                {
                    MessageBox.Show("请选择采购档案。", "需要档案", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (Items.Count == 0)
                {
                    MessageBox.Show("请至少填写一条物料明细。", "缺少明细", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Resize += (s, ev) => {
                _items.Width = card.ClientSize.Width - 52;
                _remark.Width = card.ClientSize.Width - 52;
                cancel.Left = card.ClientSize.Width - 136;
                save.Left = card.ClientSize.Width - 238;
                cancel.Top = save.Top = card.ClientSize.Height - 70;
            };
            card.Controls.AddRange(new Control[] { title, sub, e, _event, itemLabel, _items, remarkLabel, _remark, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }
    }
}
