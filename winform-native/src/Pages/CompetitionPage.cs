using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CompetitionPage : UserControl, IAppPage
    {
        private static readonly Dictionary<string, string> TypeGroups = new Dictionary<string, string>
        {
            { "机器人电子", "电子机器人" },
            { "集成电路", "电子机器人" },
            { "嵌入式系统", "电子机器人" },
            { "光电工程", "电子机器人" },
            { "通信技术", "电子机器人" },
            { "网络安全", "电子机器人" },
            { "信息技术", "电子机器人" },
            { "物联网", "电子机器人" },
            { "人工智能", "电子机器人" },
            { "化工设计/工程实践", "机械" },
            { "化工实验/实践", "机械" },
            { "力学基础", "数学基础" },
            { "物理实验/创新", "数学基础" },
            { "统计/数据科学", "数学基础" },
            { "化学实验/创新", "数学基础" },
            { "医学技能（临床医学/中医学/预防医学/护理学）", "医学技能" },
            { "基础医学创新研究（7个学科赛道×创新研究/实验设计两类）", "医学技能" },
            { "生命科学/科研创新", "医学技能" },
            { "外语（语言文化/人文）", "外语" },
            { "综合（土建）", "综合" },
            { "综合（风景园林）", "综合" },
            { "综合（水利）", "综合" },
            { "测绘/地信/遥感", "综合" },
            { "地质/地学", "综合" },
            { "按专业大类设赛项（2023-2027执行规划：中职组ZZ编号、高职组GZ编号；2025年改革为42条赛道）", "专业" },
            { "六大领域60余个赛项（第48届共64项，2026年9月在上海举办，中国首次承办）", "综合" },
            { "与世赛赛项一一对应（60余项，覆盖制造与工程技术、信息与通信技术等六大领域）", "综合" },
            { "180余个赛项，覆盖大数据、人工智能、机器人、智能制造、数字孪生、云计算、区块链、轨道交通、虚拟仿真等；分国内赛与国际赛（技术创新赛、未来技能挑战赛）", "综合" }
        };

        private readonly AppState _state;
        private readonly TextBox _search;
        private readonly ComboBox _difficulty;
        private readonly FlowLayoutPanel _typeChips;
        private readonly Panel _timelineHost;
        private readonly ToolTip _cardTip;
        private readonly Label _count;
        private readonly Label _status;
        private readonly List<Dictionary<string, object>> _all = new List<Dictionary<string, object>>();
        private string _activeType = "全部";
        private bool _loading;

        public CompetitionPage(AppState state)
        {
            _state = state;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            TableLayoutPanel root = new TableLayoutPanel
            {
                Dock = DockStyle.Fill,
                ColumnCount = 1,
                RowCount = 3,
                BackColor = Theme.Background
            };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 104));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));

            RoundedPanel toolbar = new RoundedPanel
            {
                Dock = DockStyle.Fill,
                Margin = new Padding(0, 0, 0, 10),
                Padding = new Padding(14),
                BorderColor = Theme.Border
            };
            _typeChips = new FlowLayoutPanel
            {
                Location = new Point(14, 10),
                Height = 34,
                Width = 1000,
                FlowDirection = FlowDirection.LeftToRight,
                WrapContents = false,
                AutoScroll = false,
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right
            };
            _search = new PlaceholderBox
            {
                PlaceholderText = "搜索竞赛名称、简称或关键词",
                Location = new Point(14, 52),
                Size = new Size(330, 34),
                Font = Theme.Font(9F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            _search.KeyDown += async (s, e) => {
                if (e.KeyCode != Keys.Enter) return;
                e.SuppressKeyPress = true;
                await RenderTimelineAsync();
            };
            ModernButton search = new ModernButton { Text = "搜索", Size = new Size(72, 34), Location = new Point(352, 52) };
            search.Tag = search.BackColor;
            search.Click += async (s, e) => await RenderTimelineAsync();
            _difficulty = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(434, 53),
                Size = new Size(126, 32),
                Font = Theme.Font(8.8F)
            };
            _difficulty.Items.AddRange(new object[] { "全部难度", "1 星", "2 星", "3 星", "4 星", "5 星" });
            _difficulty.SelectedIndex = 0;
            _difficulty.SelectedIndexChanged += async (s, e) => await RenderTimelineAsync();
            _count = new Label
            {
                Text = "正在读取竞赛数据…",
                AutoSize = true,
                Font = Theme.Font(8.2F),
                ForeColor = Theme.Muted,
                Location = new Point(580, 61)
            };
            toolbar.Controls.Add(_typeChips);
            toolbar.Controls.Add(_search);
            toolbar.Controls.Add(search);
            toolbar.Controls.Add(_difficulty);
            toolbar.Controls.Add(_count);
            toolbar.Resize += (s, e) => _typeChips.Width = toolbar.ClientSize.Width - 28;

            _timelineHost = new Panel
            {
                Dock = DockStyle.Fill,
                AutoScroll = true,
                BackColor = Theme.Background,
                Padding = new Padding(0)
            };
            _cardTip = new ToolTip
            {
                AutoPopDelay = 9000,
                InitialDelay = 450,
                ReshowDelay = 150,
                ShowAlways = true
            };
            root.Controls.Add(toolbar, 0, 0);
            root.Controls.Add(_timelineHost, 0, 1);
            _status = new Label
            {
                Text = "正在加载竞赛库…",
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                Dock = DockStyle.Fill,
                TextAlign = ContentAlignment.BottomLeft
            };
            root.Controls.Add(_status, 0, 2);
            Controls.Add(root);
        }

        public async Task LoadAsync()
        {
            if (_loading) return;
            _loading = true;
            _status.Text = "正在加载竞赛库…";
            try
            {
                List<Dictionary<string, object>> rows = await _state.Api.GetRowsAsync("/competition");
                _all.Clear();
                _all.AddRange(rows);
                RebuildTypeChips();
                await RenderTimelineAsync();
                _status.Text = "共 " + rows.Count + " 项 A 类竞赛 · 点击卡片查看完整资料";
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
            finally
            {
                _loading = false;
            }
        }

        private void RebuildTypeChips()
        {
            _typeChips.SuspendLayout();
            _typeChips.Controls.Clear();
            Dictionary<string, int> counts = new Dictionary<string, int>();
            foreach (Dictionary<string, object> item in _all)
            {
                string type = GroupType(JsonUtil.Str(item, "type"));
                if (string.IsNullOrWhiteSpace(type)) continue;
                counts[type] = counts.ContainsKey(type) ? counts[type] + 1 : 1;
            }
            AddChip("全部", _all.Count);
            foreach (KeyValuePair<string, int> group in counts.OrderByDescending(x => x.Value).ThenBy(x => x.Key))
                AddChip(group.Key, group.Value);
            _typeChips.ResumeLayout(true);
        }

        private void AddChip(string text, int count)
        {
            Font font = Theme.Font(8.2F, FontStyle.Bold);
            int width = Math.Max(54, TextRenderer.MeasureText(text, font).Width + 22);
            bool selected = _activeType == text;
            ModernButton chip = new ModernButton
            {
                Text = text,
                Size = new Size(width, 30),
                Margin = new Padding(0, 0, 7, 0),
                Font = font,
                BackColor = selected ? Theme.Primary : Theme.Surface,
                ForeColor = selected ? Color.White : Theme.Muted,
                HoverColor = selected ? Theme.PrimaryDark : Theme.PrimarySoft,
                BorderColor = selected ? Theme.Primary : Theme.Border
            };
            chip.Tag = chip.BackColor;
            chip.Click += async (s, e) => {
                _activeType = text;
                RebuildTypeChips();
                await RenderTimelineAsync();
            };
            _typeChips.Controls.Add(chip);
        }

        private async Task RenderTimelineAsync()
        {
            string keyword = _search.Text.Trim().ToLowerInvariant();
            int difficulty = _difficulty.SelectedIndex;
            List<Dictionary<string, object>> filtered = _all.Where(item =>
            {
                string type = GroupType(JsonUtil.Str(item, "type"));
                if (_activeType != "全部" && type != _activeType) return false;
                if (difficulty > 0 && JsonUtil.Int(item, "difficulty") != difficulty) return false;
                if (keyword.Length > 0)
                {
                    string text = (JsonUtil.Str(item, "name") + " " + JsonUtil.Str(item, "short_name") + " "
                        + JsonUtil.Str(item, "type") + " " + JsonUtil.Str(item, "suitable_major")).ToLowerInvariant();
                    if (!text.Contains(keyword)) return false;
                }
                return true;
            }).ToList();

            BuildTimeline(filtered);
            _count.Text = filtered.Count + " 项竞赛";
            _status.Text = "当前筛选 " + filtered.Count + " 项 · 数据来自 Engineer-Compass 知识库";
            await Task.FromResult(0);
        }

        private void BuildTimeline(List<Dictionary<string, object>> rows)
        {
            _timelineHost.SuspendLayout();
            _timelineHost.Controls.Clear();
            TableLayoutPanel grid = new TableLayoutPanel
            {
                AutoSize = true,
                AutoSizeMode = AutoSizeMode.GrowAndShrink,
                ColumnCount = 13,
                RowCount = 2,
                Location = new Point(0, 0),
                BackColor = Theme.Background,
                Margin = new Padding(0)
            };
            grid.RowStyles.Add(new RowStyle(SizeType.Absolute, 34));
            grid.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            for (int month = 1; month <= 12; month++)
            {
                grid.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 196));
                grid.Controls.Add(MonthHeader(UiText.Month(month), Theme.Surface), month - 1, 0);
                grid.Controls.Add(MonthColumn(rows.Where(x => JsonUtil.Int(x, "start_month") == month).ToList(), month, false), month - 1, 1);
            }
            grid.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 196));
            grid.Controls.Add(MonthHeader("时间待定", Theme.Background), 12, 0);
            grid.Controls.Add(MonthColumn(rows.Where(x => JsonUtil.Int(x, "start_month") <= 0).ToList(), 0, true), 12, 1);
            _timelineHost.Controls.Add(grid);
            _timelineHost.ResumeLayout(true);
        }

        private Control MonthHeader(string text, Color back)
        {
            return new Label
            {
                Text = text,
                Dock = DockStyle.Fill,
                BackColor = back,
                ForeColor = Theme.Muted,
                TextAlign = ContentAlignment.MiddleCenter,
                Font = Theme.Font(8.8F, FontStyle.Bold),
                Margin = new Padding(0, 0, 8, 0)
            };
        }

        private Control MonthColumn(List<Dictionary<string, object>> rows, int month, bool pending)
        {
            FlowLayoutPanel column = new FlowLayoutPanel
            {
                Width = 188,
                AutoSize = true,
                AutoSizeMode = AutoSizeMode.GrowAndShrink,
                FlowDirection = FlowDirection.TopDown,
                WrapContents = false,
                Margin = new Padding(0, 0, 8, 0),
                Padding = new Padding(0, 4, 0, 4),
                BackColor = pending ? Theme.Background : Theme.Background
            };
            foreach (Dictionary<string, object> item in rows)
            {
                CompetitionCard card = new CompetitionCard
                {
                    Width = 180,
                    Height = 72,
                    ShortName = FirstNonEmpty(JsonUtil.Str(item, "short_name"), JsonUtil.Str(item, "name")),
                    TypeName = GroupType(JsonUtil.Str(item, "type")),
                    Difficulty = JsonUtil.Int(item, "difficulty"),
                    IsAiSource = JsonUtil.Str(item, "source_type") != "official",
                    Data = item
                };
                card.Click += async (s, e) => await OpenCompetitionAsync(item);
                _cardTip.SetToolTip(card, card.ShortName);
                column.Controls.Add(card);
            }
            if (rows.Count == 0)
            {
                column.Controls.Add(new Label
                {
                    Text = "—",
                    Width = 178,
                    Height = 52,
                    TextAlign = ContentAlignment.MiddleCenter,
                    ForeColor = Theme.Subtle,
                    Font = Theme.Font(12F)
                });
            }
            return column;
        }

        private async Task OpenCompetitionAsync(Dictionary<string, object> summary)
        {
            try
            {
                _status.Text = "正在加载竞赛资料…";
                int id = JsonUtil.Int(summary, "id");
                Dictionary<string, object> detail = await _state.Api.GetObjectAsync("/competition/" + id);
                if (detail.Count == 0) detail = summary;
                using (CompetitionDetailDialog dialog = new CompetitionDetailDialog(_state, detail))
                    dialog.ShowDialog(FindForm());
                _status.Text = "已加载竞赛资料";
            }
            catch (Exception ex)
            {
                _status.Text = "资料加载失败：" + ex.Message;
            }
        }

        public static string GroupType(string type)
        {
            if (string.IsNullOrWhiteSpace(type)) return "其他";
            string group;
            return TypeGroups.TryGetValue(type, out group) ? group : type;
        }

        private string FirstNonEmpty(params string[] values)
        {
            foreach (string value in values) if (!string.IsNullOrWhiteSpace(value)) return value;
            return "";
        }
    }
}
