using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ExpenseRowDialog : Form
    {
        private sealed class TeamItem
        {
            public int Id { get; set; }
            public string Name { get; set; }
            public override string ToString() { return Name; }
        }

        private readonly ComboBox _category;
        private readonly ComboBox _team;
        private readonly ComboBox _member;
        private readonly TextBox _description;
        private readonly TextBox _place;
        private readonly TextBox _itemName;
        private readonly TextBox _remark;
        private readonly NumericUpDown _amount;
        private readonly DateTimePicker _date;

        public string CategoryKey
        {
            get
            {
                string text = Convert.ToString(_category.SelectedItem);
                if (text.StartsWith("车票")) return "train";
                if (text.StartsWith("住宿")) return "hotel";
                if (text.StartsWith("耗材")) return "prop";
                if (text.StartsWith("零散")) return "misc";
                if (text.StartsWith("邮寄")) return "mail";
                return "reg";
            }
        }
        public int TeamId { get { TeamItem item = _team.SelectedItem as TeamItem; return item == null ? 0 : item.Id; } }
        public string OwnerName { get { return Convert.ToString(_member.SelectedItem); } }
        public double Amount { get { return (double)_amount.Value; } }
        public string DataText { get { return _description.Text.Trim(); } }
        public string Place { get { return _place.Text.Trim(); } }
        public string ItemName { get { return _itemName.Text.Trim(); } }
        public string Remark { get { return _remark.Text.Trim(); } }
        public string DateText { get { return _date.Value.ToString("yyyy-MM-dd"); } }

        public ExpenseRowDialog(List<Dictionary<string, object>> teams, List<Dictionary<string, object>> members)
        {
            Text = "新增报销记录";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(620, 600);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label { Text = "新增费用记录", Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 20) };
            Label sub = new Label { Text = "负责人可代录公用费用；成员名下记录归属本人。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 51) };

            Label c = new Label { Text = "费用类别", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 84) };
            _category = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(26, 107), Size = new Size(170, 34), Font = Theme.Font(9F) };
            _category.Items.AddRange(new object[] { "报名费", "车票", "住宿", "邮寄费", "耗材道具", "零散票据" });
            _category.SelectedIndex = 0;
            Label t = new Label { Text = "所属队伍", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(214, 84) };
            _team = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(214, 107), Size = new Size(160, 34), Font = Theme.Font(9F) };
            _team.Items.Add(new TeamItem { Id = 0, Name = "全项目统一支付" });
            foreach (Dictionary<string, object> team in teams)
                _team.Items.Add(new TeamItem { Id = JsonUtil.Int(team, "id"), Name = JsonUtil.Str(team, "name") });
            if (_team.Items.Count > 0) _team.SelectedIndex = 0;
            Label m = new Label { Text = "归属人", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(392, 84) };
            _member = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(392, 107), Size = new Size(170, 34), Font = Theme.Font(9F) };
            foreach (Dictionary<string, object> member in members)
                _member.Items.Add(JsonUtil.Str(member, "name"));
            if (_member.Items.Count > 0) _member.SelectedIndex = 0;
            _team.SelectedIndexChanged += (s, e) => RefreshMembers(members);

            Label d = new Label { Text = "金额", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 157) };
            _amount = new NumericUpDown { Location = new Point(26, 180), Size = new Size(130, 34), Minimum = 0, Maximum = 10000000, DecimalPlaces = 2, Font = Theme.Font(9F) };
            Label date = new Label { Text = "发生日期", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(174, 157) };
            _date = new DateTimePicker { Location = new Point(174, 180), Size = new Size(150, 34), Format = DateTimePickerFormat.Custom, CustomFormat = "yyyy-MM-dd", Value = DateTime.Today };
            Label itemName = new Label { Text = "项目 / 地点", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(342, 157) };
            _itemName = new PlaceholderBox { PlaceholderText = "车次 / 酒店 / 物品名称", Location = new Point(342, 180), Size = new Size(220, 34), Font = Theme.Font(9F) };

            Label place = new Label { Text = "出发地 / 目的地", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 230) };
            _place = new PlaceholderBox { PlaceholderText = "例如：南昌 → 上海", Location = new Point(26, 253), Size = new Size(536, 34), Font = Theme.Font(9F) };
            Label desc = new Label { Text = "用途说明", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 303) };
            _description = new TextBox { Multiline = true, Location = new Point(26, 326), Size = new Size(536, 70), Font = Theme.Font(9F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface, MaxLength = 200 };
            Label remark = new Label { Text = "备注", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 412) };
            _remark = new TextBox { Multiline = true, Location = new Point(26, 435), Size = new Size(536, 58), Font = Theme.Font(9F), BorderStyle = BorderStyle.FixedSingle, BackColor = Theme.Surface, MaxLength = 200 };

            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(86, 36),
                Location = new Point(376, 518),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton { Text = "保存记录", Size = new Size(100, 36), Location = new Point(462, 518) };
            save.Tag = save.BackColor;
            save.Click += (s, e) => {
                if (_team.SelectedItem == null || string.IsNullOrWhiteSpace(OwnerName))
                {
                    MessageBox.Show("请选择队伍和归属人。", "缺少归属", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (_amount.Value <= 0)
                {
                    MessageBox.Show("金额必须大于 0。", "金额不正确", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            card.Controls.AddRange(new Control[] { title, sub, c, _category, t, _team, m, _member, d, _amount, date, _date, itemName, _itemName, place, _place, desc, _description, remark, _remark, cancel, save });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = save;
            CancelButton = cancel;
        }

        private int TeamIdOf(Dictionary<string, object> member)
        {
            return JsonUtil.Int(member, "team_id");
        }

        private void RefreshMembers(List<Dictionary<string, object>> members)
        {
            _member.Items.Clear();
            int teamId = TeamId;
            foreach (Dictionary<string, object> member in members)
                if (teamId == 0 || TeamIdOf(member) == teamId) _member.Items.Add(JsonUtil.Str(member, "name"));
            if (_member.Items.Count > 0) _member.SelectedIndex = 0;
        }

        public Dictionary<string, object> BuildData()
        {
            Dictionary<string, object> data = new Dictionary<string, object>();
            switch (CategoryKey)
            {
                case "train":
                    data["出发时间"] = DateText;
                    data["到达时间"] = DateText;
                    data["出发地"] = Place;
                    data["到达地"] = Place;
                    data["车次"] = ItemName;
                    data["座位等级"] = "";
                    data["金额"] = Amount;
                    data["备注"] = Remark;
                    break;
                case "hotel":
                    data["酒店名称"] = ItemName;
                    data["房号"] = "";
                    data["入住日期"] = DateText;
                    data["退房日期"] = DateText;
                    data["实付金额"] = Amount;
                    data["备注"] = Remark;
                    break;
                case "prop":
                    data["购买人"] = OwnerName;
                    data["物品名称"] = ItemName;
                    data["金额"] = Amount;
                    data["是否日常家用"] = "否";
                    data["备注"] = Remark;
                    break;
                case "misc":
                    data["票据名称"] = string.IsNullOrWhiteSpace(ItemName) ? "零散票据" : ItemName;
                    data["金额"] = Amount;
                    data["备注"] = Remark;
                    break;
                case "mail":
                    data["金额"] = Amount;
                    data["备注"] = Remark;
                    break;
                default:
                    data["金额"] = Amount;
                    data["备注"] = Remark;
                    break;
            }
            if (!string.IsNullOrWhiteSpace(DataText)) data["用途说明"] = DataText;
            return data;
        }
    }
}
