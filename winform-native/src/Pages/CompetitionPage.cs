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
        private readonly AppState _state;
        private readonly TextBox _search;
        private readonly ComboBox _type;
        private readonly ComboBox _difficulty;
        private readonly DataGridView _grid;
        private readonly Label _detailTitle;
        private readonly Label _detailMeta;
        private readonly RichTextBox _detailBody;
        private readonly ModernButton _planButton;
        private readonly ModernButton _openButton;
        private readonly Label _status;
        private readonly List<Dictionary<string, object>> _all = new List<Dictionary<string, object>>();
        private Dictionary<string, object> _selected;
        private bool _loading;

        public CompetitionPage(AppState state)
        {
            _state = state;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 3, BackColor = Theme.Background };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 58));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));

            RoundedPanel toolbar = new RoundedPanel { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 0, 10), Padding = new Padding(12), BorderColor = Theme.Border };
            _search = new PlaceholderBox
            {
                PlaceholderText = "搜索竞赛名称或简称",
                Location = new Point(14, 12),
                Size = new Size(270, 32),
                Font = Theme.Font(9F),
                BorderStyle = BorderStyle.FixedSingle,
                Anchor = AnchorStyles.Top | AnchorStyles.Left
            };
            _type = FilterCombo(new[] { "全部赛道", "电子机器人", "机械", "综合", "数学基础", "设计艺术", "经管商科", "医学技能" }, 300);
            _difficulty = FilterCombo(new[] { "全部难度", "1 星", "2 星", "3 星", "4 星", "5 星" }, 460, 120);
            ModernButton apply = new ModernButton { Text = "筛选", Size = new Size(72, 32), Location = new Point(594, 12) };
            apply.Tag = apply.BackColor;
            apply.Click += async (s, e) => await ApplyFilterAsync();
            _openButton = new ModernButton
            {
                Text = "官网入口",
                Size = new Size(92, 32),
                Location = new Point(676, 12),
                BackColor = Theme.Surface,
                ForeColor = Theme.Primary,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border,
                Visible = false
            };
            _openButton.Tag = _openButton.BackColor;
            _openButton.Click += (s, e) => OpenOfficial();
            _planButton = new ModernButton
            {
                Text = "生成 AI 备赛计划",
                Size = new Size(132, 32),
                Location = new Point(776, 12),
                BackColor = Theme.Primary,
                Visible = false
            };
            _planButton.Tag = _planButton.BackColor;
            _planButton.Click += async (s, e) => await GeneratePlanAsync();
            toolbar.Controls.AddRange(new Control[] { _search, _type, _difficulty, apply, _openButton, _planButton });

            SplitContainer split = new SplitContainer
            {
                Dock = DockStyle.Fill,
                Orientation = Orientation.Vertical,
                SplitterWidth = 8,
                BackColor = Theme.Background,
                Margin = new Padding(0),
                FixedPanel = FixedPanel.Panel1
            };
            split.Panel1.BackColor = Theme.Background;
            split.Panel2.BackColor = Theme.Background;

            RoundedPanel listCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12), Margin = new Padding(0) };
            _grid = CreateGrid();
            _grid.Dock = DockStyle.Fill;
            _grid.SelectionChanged += async (s, e) => await LoadSelectedAsync();
            _grid.CellDoubleClick += async (s, e) => await LoadSelectedAsync();
            listCard.Controls.Add(_grid);
            split.Panel1.Controls.Add(listCard);

            RoundedPanel detailCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(20), Margin = new Padding(0) };
            _detailTitle = new Label { Text = "选择一项竞赛", Font = Theme.Font(17F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(20, 17) };
            _detailMeta = new Label { Text = "左侧列表会展示全年竞赛与关键月份。", Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(22, 48) };
            _detailBody = new RichTextBox
            {
                BorderStyle = BorderStyle.None,
                ReadOnly = true,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9F),
                Location = new Point(20, 78),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right | AnchorStyles.Bottom
            };
            detailCard.Resize += (s, e) => _detailBody.Size = new Size(detailCard.ClientSize.Width - 40, detailCard.ClientSize.Height - 96);
            detailCard.Controls.Add(_detailBody);
            detailCard.Controls.Add(_detailMeta);
            detailCard.Controls.Add(_detailTitle);
            split.Panel2.Controls.Add(detailCard);
            root.Controls.Add(toolbar, 0, 0);
            root.Controls.Add(split, 0, 1);

            _status = new Label { Text = "正在加载竞赛库…", ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Dock = DockStyle.Fill, TextAlign = ContentAlignment.BottomLeft };
            root.Controls.Add(_status, 0, 2);
            Controls.Add(root);

            bool splitReady = false;
            split.SizeChanged += (s, e) => {
                if (!splitReady && split.Width > 700)
                {
                    split.SplitterDistance = Math.Max(430, (int)(split.Width * 0.46));
                    splitReady = true;
                }
            };
        }

        private ComboBox FilterCombo(string[] items, int x, int width = 150)
        {
            ComboBox box = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Font = Theme.Font(8.7F),
                Location = new Point(x, 12),
                Size = new Size(width, 32)
            };
            box.Items.AddRange(items);
            box.SelectedIndex = 0;
            return box;
        }

        private DataGridView CreateGrid()
        {
            DataGridView grid = new DataGridView
            {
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
                Font = Theme.Font(8.8F),
                RowTemplate = { Height = 46 }
            };
            grid.ColumnHeadersDefaultCellStyle.BackColor = Theme.Surface;
            grid.ColumnHeadersDefaultCellStyle.ForeColor = Theme.Muted;
            grid.ColumnHeadersDefaultCellStyle.Font = Theme.Font(8F, FontStyle.Bold);
            grid.ColumnHeadersHeight = 38;
            grid.DefaultCellStyle.BackColor = Theme.Surface;
            grid.DefaultCellStyle.ForeColor = Theme.Text;
            grid.DefaultCellStyle.SelectionBackColor = Theme.PrimarySoft;
            grid.DefaultCellStyle.SelectionForeColor = Theme.PrimaryDark;
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "竞赛名称", FillWeight = 55 });
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "month", HeaderText = "月份", FillWeight = 15 });
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "type", HeaderText = "赛道", FillWeight = 22 });
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "diff", HeaderText = "难度", FillWeight = 18 });
            return grid;
        }

        public async Task LoadAsync()
        {
            _status.Text = "正在加载竞赛库…";
            try
            {
                List<Dictionary<string, object>> rows = await _state.Api.GetRowsAsync("/competition");
                _all.Clear();
                _all.AddRange(rows);
                BindRows(rows);
                await LoadSelectedAsync();
                _status.Text = "共 " + rows.Count + " 项 A 类竞赛 · 数据来自 Engineer-Compass 知识库";
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
        }

        private async Task ApplyFilterAsync()
        {
            if (_loading) return;
            string keyword = _search.Text.Trim().ToLowerInvariant();
            string type = _type.SelectedIndex > 0 ? Convert.ToString(_type.SelectedItem) : "";
            int difficulty = _difficulty.SelectedIndex;
            List<Dictionary<string, object>> rows = _all.Where(row =>
            {
                string name = JsonUtil.Str(row, "name").ToLowerInvariant();
                string shortName = JsonUtil.Str(row, "short_name").ToLowerInvariant();
                if (keyword.Length > 0 && !name.Contains(keyword) && !shortName.Contains(keyword)) return false;
                if (type.Length > 0 && JsonUtil.Str(row, "type") != type) return false;
                if (difficulty > 0 && JsonUtil.Int(row, "difficulty") != difficulty) return false;
                return true;
            }).ToList();
            BindRows(rows);
            await LoadSelectedAsync();
            _status.Text = "筛选结果 " + rows.Count + " 项";
        }

        private void BindRows(List<Dictionary<string, object>> rows)
        {
            _loading = true;
            _grid.Rows.Clear();
            foreach (Dictionary<string, object> row in rows)
            {
                int index = _grid.Rows.Add(
                    JsonUtil.Str(row, "name"),
                    UiText.Month(JsonUtil.Int(row, "start_month")),
                    JsonUtil.Str(row, "type"),
                    UiText.Difficulty(JsonUtil.Int(row, "difficulty"))
                );
                _grid.Rows[index].Tag = row;
            }
            if (_grid.Rows.Count > 0)
            {
                _grid.Rows[0].Selected = true;
                _grid.CurrentCell = _grid.Rows[0].Cells[0];
            }
            _loading = false;
        }

        private async Task LoadSelectedAsync()
        {
            if (_loading || _grid.SelectedRows.Count == 0) return;
            Dictionary<string, object> row = _grid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (row == null) return;
            int id = JsonUtil.Int(row, "id");
            RenderBasic(row);
            _status.Text = "正在加载竞赛详情…";
            try
            {
                Dictionary<string, object> detail = await _state.Api.GetObjectAsync("/competition/" + id);
                _selected = detail;
                RenderDetail(detail);
                _openButton.Visible = !string.IsNullOrWhiteSpace(JsonUtil.Str(detail, "official_url"));
                _planButton.Visible = _state.IsLoggedIn;
                _status.Text = "竞赛详情已同步";
            }
            catch (Exception ex)
            {
                _status.Text = "详情加载失败：" + ex.Message;
            }
        }

        private void RenderBasic(Dictionary<string, object> comp)
        {
            _detailTitle.Text = JsonUtil.Str(comp, "name");
            _detailMeta.Text = JsonUtil.Str(comp, "type") + "  ·  " + UiText.Month(JsonUtil.Int(comp, "start_month"))
                + "  ·  " + UiText.Difficulty(JsonUtil.Int(comp, "difficulty"));
            _detailBody.Clear();
            Append(_detailBody, "正在读取赛项、技术栈与学习资源…\n\n", Theme.Font(9F), Theme.Muted, Padding.Empty);
            Append(_detailBody, "已选竞赛：" + JsonUtil.Str(comp, "short_name") + "\n", Theme.Font(9F, FontStyle.Bold), Theme.PrimaryDark, Padding.Empty);
            _openButton.Visible = !string.IsNullOrWhiteSpace(JsonUtil.Str(comp, "official_url"));
            _planButton.Visible = _state.IsLoggedIn;
        }

        private void RenderDetail(Dictionary<string, object> comp)
        {
            _detailTitle.Text = JsonUtil.Str(comp, "name");
            string month = UiText.Month(JsonUtil.Int(comp, "start_month"));
            string cycle = JsonUtil.Str(comp, "cycle");
            string type = JsonUtil.Str(comp, "type");
            string diff = UiText.Difficulty(JsonUtil.Int(comp, "difficulty"));
            _detailMeta.Text = type + "  ·  " + month + "  ·  " + diff + (string.IsNullOrWhiteSpace(cycle) ? "" : "  ·  " + cycle);

            _detailBody.Clear();
            Append(_detailBody, "竞赛简介\n", Theme.Font(10F, FontStyle.Bold), Theme.Text, new Padding(0, 0, 0, 8));
            Append(_detailBody, (JsonUtil.Str(comp, "intro") + "\n\n"), Theme.Font(9F), Theme.Muted, new Padding(0, 0, 0, 12));

            List<Dictionary<string, object>> process = JsonUtil.Rows(comp, "process");
            if (process.Count > 0)
            {
                Append(_detailBody, "赛项与技术方向\n", Theme.Font(10F, FontStyle.Bold), Theme.Text, new Padding(0, 0, 0, 8));
                foreach (Dictionary<string, object> p in process)
                {
                    string name = JsonUtil.Str(p, "phase_name");
                    if (string.IsNullOrWhiteSpace(name)) name = JsonUtil.Str(p, "name");
                    Append(_detailBody, "· " + (string.IsNullOrWhiteSpace(name) ? "未命名赛项" : name) + "\n", Theme.Font(9F, FontStyle.Bold), Theme.PrimaryDark, new Padding(0, 4, 0, 3));
                    string desc = JsonUtil.Str(p, "description");
                    if (string.IsNullOrWhiteSpace(desc)) desc = JsonUtil.Str(p, "timeline_raw");
                    if (!string.IsNullOrWhiteSpace(desc)) Append(_detailBody, UiText.Short(desc, 240) + "\n", Theme.Font(8.7F), Theme.Muted, new Padding(0, 0, 0, 5));
                    List<Dictionary<string, object>> stack = JsonUtil.Rows(p, "tech_stack");
                    if (stack.Count > 0)
                    {
                        string tech = string.Join(" · ", stack.Select(x => JsonUtil.Str(x, "node_name")).Where(x => !string.IsNullOrWhiteSpace(x)).Take(8));
                        if (!string.IsNullOrWhiteSpace(tech)) Append(_detailBody, "技术栈  " + tech + "\n", Theme.Font(8.5F), Theme.Text, new Padding(0, 0, 0, 7));
                    }
                }
                Append(_detailBody, "\n", Theme.Font(8F), Theme.Text, Padding.Empty);
            }

            List<Dictionary<string, object>> media = JsonUtil.Rows(comp, "media");
            if (media.Count > 0)
            {
                Append(_detailBody, "推荐资源\n", Theme.Font(10F, FontStyle.Bold), Theme.Text, new Padding(0, 8, 0, 7));
                foreach (Dictionary<string, object> item in media.Take(10))
                {
                    string title = JsonUtil.Str(item, "title");
                    string provider = JsonUtil.Str(item, "provider");
                    string source = JsonUtil.Str(item, "source_type");
                    string line = "· " + title + (string.IsNullOrWhiteSpace(provider) ? "" : "  /  " + provider)
                        + (source == "manual" ? "  [已核实]" : "");
                    Append(_detailBody, line + "\n", Theme.Font(8.7F), Theme.Text, new Padding(0, 0, 0, 4));
                }
            }
        }

        private void Append(RichTextBox box, string text, Font font, Color color, Padding margin)
        {
            int start = box.TextLength;
            box.AppendText(text);
            box.Select(start, text.Length);
            box.SelectionFont = font;
            box.SelectionColor = color;
            box.SelectionStart = box.TextLength;
            box.SelectionLength = 0;
            box.ScrollToCaret();
        }

        private async Task GeneratePlanAsync()
        {
            if (!_state.IsLoggedIn)
            {
                MessageBox.Show("请先登录后再生成备赛计划。", "需要登录", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            if (_selected == null) return;
            int compId = JsonUtil.Int(_selected, "id");
            _planButton.Enabled = false;
            _planButton.Text = "正在生成…";
            try
            {
                await _state.Api.PostObjectAsync("/schedule/add", new Dictionary<string, object> { { "comp_id", compId } }, 100);
                MessageBox.Show("备赛计划已生成并加入“日程计划”。", "生成成功", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                MessageBox.Show(ex.Message, "生成失败", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
            finally
            {
                _planButton.Enabled = true;
                _planButton.Text = "生成 AI 备赛计划";
            }
        }

        private void OpenOfficial()
        {
            string url = JsonUtil.Str(_selected, "official_url");
            if (string.IsNullOrWhiteSpace(url)) return;
            try { System.Diagnostics.Process.Start(url); }
            catch (Exception ex) { MessageBox.Show(ex.Message, "无法打开链接", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }
    }
}
