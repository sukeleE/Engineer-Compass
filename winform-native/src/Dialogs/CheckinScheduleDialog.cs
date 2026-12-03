using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CheckinScheduleDialog : Form
    {
        private readonly TextBox _title;
        private readonly ComboBox _kind;
        private readonly ComboBox _freq;
        private readonly ComboBox _weekday;
        private readonly TextBox _dueTime;
        private readonly DateTimePicker _startDate;
        private readonly DateTimePicker _endDate;
        private readonly DateTimePicker _onceAt;
        private readonly CheckBox _allowLate;
        private readonly CheckBox _needProgress;
        private readonly CheckBox _needRating;
        private readonly ComboBox _autoFeature;
        private readonly Label _freqLabel;
        private readonly Label _weekdayLabel;
        private readonly Label _dueLabel;
        private readonly Label _startLabel;
        private readonly Label _endLabel;
        private readonly Label _onceLabel;
        private readonly ModernButton _save;
        private readonly Dictionary<string, object> _existing;

        public Dictionary<string, object> BuildBody()
        {
            string kind = _kind.SelectedIndex == 1 ? "once" : "recurring";
            Dictionary<string, object> body = new Dictionary<string, object>
            {
                { "title", _title.Text.Trim() },
                { "kind", kind },
                { "allow_late", _allowLate.Checked ? 1 : 0 },
                { "need_self_progress", _needProgress.Checked ? 1 : 0 },
                { "need_self_rating", _needRating.Checked ? 1 : 0 },
                { "auto_feature", _autoFeature.SelectedIndex == 1 ? 4 : (_autoFeature.SelectedIndex == 2 ? 5 : 0) }
            };
            if (kind == "once")
            {
                body["once_at"] = _onceAt.Value.ToString("yyyy-MM-dd'T'HH:mm");
            }
            else
            {
                body["freq"] = _freq.SelectedIndex == 1 ? "weekly" : "daily";
                body["due_time"] = _dueTime.Text.Trim();
                body["start_date"] = _startDate.Value.ToString("yyyy-MM-dd");
                body["end_date"] = _endDate.Checked ? _endDate.Value.ToString("yyyy-MM-dd") : "";
                if (_freq.SelectedIndex == 1) body["weekdays"] = new List<int> { _weekday.SelectedIndex + 1 };
            }
            return body;
        }

        public CheckinScheduleDialog(Dictionary<string, object> existing)
        {
            _existing = existing;
            bool edit = existing != null;
            Text = edit ? "编辑打卡任务" : "新建打卡任务";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(620, 600);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = edit ? "编辑周期打卡任务" : "新建周期打卡任务",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = "可设置每日/每周周期任务，或一次性定时汇报。",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            Label titleLabel = LabelAt("任务名称", 26, 86);
            _title = new PlaceholderBox
            {
                PlaceholderText = "例如：每周项目进度汇报",
                Location = new Point(26, 109),
                Size = new Size(520, 34),
                MaxLength = 40,
                Font = Theme.Font(9.2F),
                Text = edit ? JsonUtil.Str(existing, "title") : ""
            };
            Label kindLabel = LabelAt("任务类型", 26, 157);
            _kind = Combo(26, 180, 180);
            _kind.Items.Add("周期任务");
            _kind.Items.Add("一次性定时汇报");
            _kind.SelectedIndex = edit && JsonUtil.Str(existing, "kind") == "once" ? 1 : 0;
            _kind.SelectedIndexChanged += (s, e) => RefreshFields();
            _freqLabel = LabelAt("周期", 226, 157);
            _freq = Combo(226, 180, 150);
            _freq.Items.Add("每日");
            _freq.Items.Add("每周");
            _freq.SelectedIndex = edit && JsonUtil.Str(existing, "freq") == "weekly" ? 1 : 0;
            _freq.SelectedIndexChanged += (s, e) => RefreshFields();
            _weekdayLabel = LabelAt("截止星期", 396, 157);
            _weekday = Combo(396, 180, 150);
            _weekday.Items.AddRange(new object[] { "周一", "周二", "周三", "周四", "周五", "周六", "周日" });
            List<int> weekdays = edit ? JsonUtil.Ints(existing, "weekdays") : new List<int>();
            _weekday.SelectedIndex = weekdays.Count > 0 ? Math.Max(0, Math.Min(6, weekdays[0] - 1)) : 6;
            _dueLabel = LabelAt("截止时间（HH:MM）", 26, 229);
            _dueTime = new PlaceholderBox
            {
                PlaceholderText = "21:00",
                Location = new Point(26, 252),
                Size = new Size(180, 34),
                Font = Theme.Font(9.2F),
                Text = edit ? JsonUtil.Str(existing, "due_time") : "21:00"
            };
            _startLabel = LabelAt("开始日期", 226, 229);
            _startDate = DatePicker(226, 252, false);
            _endLabel = LabelAt("结束日期（可选）", 396, 229);
            _endDate = DatePicker(396, 252, true);
            ApplyDate(_startDate, edit ? JsonUtil.Str(existing, "start_date") : DateTime.Today.ToString("yyyy-MM-dd"), false);
            ApplyDate(_endDate, edit ? JsonUtil.Str(existing, "end_date") : "", true);
            _onceLabel = LabelAt("定时汇报截止时间", 26, 229);
            _onceAt = new DateTimePicker
            {
                Location = new Point(26, 252),
                Size = new Size(220, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "yyyy-MM-dd HH:mm",
                Value = DateTime.Now.AddDays(1)
            };
            string onceAt = edit ? JsonUtil.Str(existing, "once_at") : "";
            if (!string.IsNullOrWhiteSpace(onceAt))
            {
                DateTime parsed;
                if (DateTime.TryParse(onceAt, out parsed)) _onceAt.Value = parsed;
            }
            Label optionLabel = LabelAt("规则选项", 26, 306);
            _allowLate = Check("允许逾期补交", 26, 330, edit ? JsonUtil.Bool(existing, "allow_late") : true);
            _needProgress = Check("提交时填写自评进度", 196, 330, edit && JsonUtil.Bool(existing, "need_self_progress"));
            _needRating = Check("提交时填写自评星级", 366, 330, edit && JsonUtil.Bool(existing, "need_self_rating"));
            Label autoLabel = LabelAt("自动评优阈值", 26, 375);
            _autoFeature = Combo(26, 398, 220);
            _autoFeature.Items.Add("不自动评优");
            _autoFeature.Items.Add("4 星及以上评优");
            _autoFeature.Items.Add("5 星评优");
            int autoFeature = edit ? JsonUtil.Int(existing, "auto_feature") : 0;
            _autoFeature.SelectedIndex = autoFeature == 4 ? 1 : (autoFeature == 5 ? 2 : 0);

            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(88, 38),
                Location = new Point(344, 510),
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            _save = new ModernButton
            {
                Text = edit ? "保存任务" : "创建任务",
                Size = new Size(102, 38),
                Location = new Point(432, 510)
            };
            _save.Tag = _save.BackColor;
            _save.Click += (s, e) => ValidateAndClose();

            card.Controls.AddRange(new Control[] {
                title, sub, titleLabel, _title, kindLabel, _kind, _freqLabel, _freq,
                _weekdayLabel, _weekday, _dueLabel, _dueTime, _startLabel, _startDate,
                _endLabel, _endDate, _onceLabel, _onceAt, optionLabel,
                _allowLate, _needProgress, _needRating, autoLabel, _autoFeature, cancel, _save
            });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = _save;
            CancelButton = cancel;
            RefreshFields();
        }

        private void RefreshFields()
        {
            bool once = _kind.SelectedIndex == 1;
            bool weekly = !once && _freq.SelectedIndex == 1;
            _freq.Visible = !once;
            _freqLabel.Visible = !once;
            _weekday.Visible = weekly;
            _weekdayLabel.Visible = weekly;
            _dueTime.Visible = !once;
            _dueLabel.Visible = !once;
            _startDate.Visible = !once;
            _startLabel.Visible = !once;
            _endDate.Visible = !once;
            _endLabel.Visible = !once;
            _onceAt.Visible = once;
            _onceLabel.Visible = once;
        }

        private void ValidateAndClose()
        {
            if (string.IsNullOrWhiteSpace(_title.Text))
            {
                MessageBox.Show("请填写任务名称。", "需要名称", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (_kind.SelectedIndex == 0)
            {
                if (!System.Text.RegularExpressions.Regex.IsMatch(_dueTime.Text.Trim(), @"^([01]\d|2[0-3]):[0-5]\d$"))
                {
                    MessageBox.Show("截止时间格式应为 HH:MM。", "时间格式错误", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                if (_endDate.Checked && _endDate.Value.Date < _startDate.Value.Date)
                {
                    MessageBox.Show("结束日期不能早于开始日期。", "日期错误", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
            }
            DialogResult = DialogResult.OK;
            Close();
        }

        private static Label LabelAt(string text, int x, int y)
        {
            return new Label { Text = text, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }

        private static ComboBox Combo(int x, int y, int width)
        {
            return new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(x, y), Size = new Size(width, 34), Font = Theme.Font(9F) };
        }

        private static CheckBox Check(string text, int x, int y, bool value)
        {
            return new CheckBox { Text = text, AutoSize = true, Font = Theme.Font(8.8F), ForeColor = Theme.Text, Location = new Point(x, y), Checked = value };
        }

        private static DateTimePicker DatePicker(int x, int y, bool optional)
        {
            return new DateTimePicker
            {
                Location = new Point(x, y),
                Size = new Size(180, 34),
                Format = DateTimePickerFormat.Custom,
                CustomFormat = "yyyy-MM-dd",
                ShowCheckBox = optional,
                Checked = !optional,
                Value = DateTime.Today
            };
        }

        private static void ApplyDate(DateTimePicker picker, string value, bool optional)
        {
            DateTime parsed;
            if (!string.IsNullOrWhiteSpace(value) && DateTime.TryParse(value, out parsed))
            {
                picker.Value = parsed;
                picker.Checked = true;
            }
            else if (optional)
            {
                picker.Checked = false;
            }
        }
    }
}
