using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CompetitionDetailDialog : Form
    {
        private readonly AppState _state;
        private readonly Dictionary<string, object> _competition;
        private readonly FlowLayoutPanel _content;
        private readonly FlowLayoutPanel _sidebar;
        private readonly List<Control> _contentCards = new List<Control>();
        private readonly List<Control> _sidebarCards = new List<Control>();

        public CompetitionDetailDialog(AppState state, Dictionary<string, object> competition)
        {
            _state = state;
            _competition = competition ?? new Dictionary<string, object>();
            Text = "竞赛资料";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(1100, 800);
            MinimumSize = new Size(900, 680);
            BackColor = Theme.Background;
            Font = Theme.Font(9.2F);
            AutoScaleMode = AutoScaleMode.Dpi;
            Theme.DoubleBuffer(this);

            TableLayoutPanel root = new TableLayoutPanel
            {
                Dock = DockStyle.Fill,
                ColumnCount = 1,
                RowCount = 3,
                BackColor = Theme.Background
            };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 124));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 64));

            Panel header = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Surface, Padding = new Padding(28, 20, 28, 14) };
            header.Paint += (s, e) => {
                using (Pen pen = new Pen(Theme.Border))
                    e.Graphics.DrawLine(pen, 0, header.Height - 1, header.Width, header.Height - 1);
            };
            Label type = new Label
            {
                Text = GroupType(JsonUtil.Str(_competition, "type")),
                AutoSize = true,
                ForeColor = Theme.PrimaryDark,
                BackColor = Theme.PrimarySoft,
                Font = Theme.Font(8F, FontStyle.Bold),
                Location = new Point(28, 18),
                Padding = new Padding(8, 4, 8, 4)
            };
            Label title = new Label
            {
                Text = JsonUtil.Str(_competition, "name"),
                AutoSize = false,
                ForeColor = Theme.Text,
                Font = Theme.Font(20F, FontStyle.Bold),
                Location = new Point(28, 44),
                Size = new Size(780, 42),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right
            };
            Label meta = new Label
            {
                Text = BuildMeta(),
                AutoSize = false,
                ForeColor = Theme.Muted,
                Font = Theme.Font(8.8F),
                Location = new Point(30, 90),
                Size = new Size(800, 24),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right
            };
            header.Resize += (s, e) => {
                title.Width = header.ClientSize.Width - 56;
                meta.Width = header.ClientSize.Width - 56;
            };
            header.Controls.Add(type);
            header.Controls.Add(title);
            header.Controls.Add(meta);

            SplitContainer body = new SplitContainer
            {
                Dock = DockStyle.Fill,
                Orientation = Orientation.Vertical,
                FixedPanel = FixedPanel.Panel2,
                SplitterWidth = 8,
                BackColor = Theme.Background,
                Margin = new Padding(0)
            };
            _content = new FlowLayoutPanel
            {
                Dock = DockStyle.Fill,
                AutoScroll = true,
                FlowDirection = FlowDirection.TopDown,
                WrapContents = false,
                BackColor = Theme.Background,
                Padding = new Padding(18, 16, 10, 16)
            };
            _sidebar = new FlowLayoutPanel
            {
                Dock = DockStyle.Fill,
                AutoScroll = true,
                FlowDirection = FlowDirection.TopDown,
                WrapContents = false,
                BackColor = Theme.Background,
                Padding = new Padding(6, 16, 18, 16)
            };
            body.Panel1.Controls.Add(_content);
            body.Panel2.Controls.Add(_sidebar);
            body.Resize += (s, e) => ResizeContent();
            _content.Resize += (s, e) => ResizeContent();
            _sidebar.Resize += (s, e) => ResizeSidebar();

            Panel footer = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Surface, Padding = new Padding(20, 12, 20, 10) };
            footer.Paint += (s, e) => {
                using (Pen pen = new Pen(Theme.Border))
                    e.Graphics.DrawLine(pen, 0, 0, footer.Width, 0);
            };
            ModernButton close = FooterButton("关闭", 82, Theme.Surface, Theme.Muted);
            close.Click += (s, e) => Close();
            ModernButton ai = FooterButton("AI 问答", 92, Theme.Surface, Theme.PrimaryDark);
            ai.Click += (s, e) => OpenAi();
            ModernButton plan = FooterButton("生成备赛计划", 122, Theme.Primary, Color.White);
            plan.Click += async (s, e) => await GeneratePlanAsync(plan);
            ModernButton official = FooterButton("官方网站", 94, Theme.Surface, Theme.PrimaryDark);
            official.Click += (s, e) => OpenOfficial();
            string officialUrl = FirstUrl("official_url", "source_url");
            official.Visible = !string.IsNullOrWhiteSpace(officialUrl);
            footer.Controls.AddRange(new Control[] { close, ai, plan, official });
            footer.Resize += (s, e) => {
                int right = footer.ClientSize.Width - 20;
                close.Left = right - close.Width;
                ai.Left = close.Left - ai.Width - 8;
                plan.Left = ai.Left - plan.Width - 8;
                official.Left = plan.Left - official.Width - 8;
            };

            root.Controls.Add(header, 0, 0);
            root.Controls.Add(body, 0, 1);
            root.Controls.Add(footer, 0, 2);
            Controls.Add(root);

            BuildSections();
            Shown += (s, e) => {
                Theme.FadeIn(this);
                body.SplitterDistance = Math.Max(620, body.Width - 334);
                ResizeContent();
                ResizeSidebar();
            };
        }

        private ModernButton FooterButton(string text, int width, Color back, Color fore)
        {
            ModernButton button = new ModernButton
            {
                Text = text,
                Size = new Size(width, 38),
                Top = 12,
                BackColor = back,
                ForeColor = fore,
                HoverColor = back == Theme.Primary ? Theme.PrimaryDark : Theme.PrimarySoft,
                BorderColor = back == Theme.Primary ? Theme.Primary : Theme.Border
            };
            button.Tag = back;
            return button;
        }

        private void BuildSections()
        {
            AddContentCard(TextCard(
                "竞赛简介",
                Empty(JsonUtil.Str(_competition, "intro"), "暂无简介"),
                JsonUtil.Str(_competition, "source_type") == "official" ? "官方资料来源" : "AI 收录，建议核对官方通知"));
            AddContentCard(TextCard(
                "时间与参赛要求",
                BuildTimelineText(),
                ""));

            List<Dictionary<string, object>> process = JsonUtil.Rows(_competition, "process");
            AddContentCard(TextCard("赛项与技术方向", process.Count == 0 ? "暂无赛项拆分。" : "共 " + process.Count + " 个赛项方向，以下为赛项说明与一级技术栈。", ""));
            foreach (Dictionary<string, object> item in process)
                AddContentCard(ProcessCard(item));

            RoundedPanel participation = TextCard(
                "适合专业与组队",
                "适合专业：" + Empty(JsonUtil.Str(_competition, "suitable_major"), "未标注")
                + "\r\n\r\n建议组队：" + Empty(JsonUtil.Str(_competition, "team"), "未标注"),
                "");
            AddContentCard(participation);

            AddSidebarCard(InfoCard());
            AddSidebarCard(ResourceCard());
            AddSidebarCard(SourceCard());
        }

        private RoundedPanel InfoCard()
        {
            string text = "月份：" + UiText.Month(JsonUtil.Int(_competition, "start_month"))
                + "\r\n难度：" + UiText.Difficulty(JsonUtil.Int(_competition, "difficulty"))
                + "\r\n周期：" + Empty(JsonUtil.Str(_competition, "cycle"), "未标注")
                + "\r\n数据年度：" + Empty(JsonUtil.Str(_competition, "data_year"), "未标注");
            return TextCard("参赛信息", text, "");
        }

        private RoundedPanel SourceCard()
        {
            string source = JsonUtil.Str(_competition, "source_type") == "official" ? "官方资料" : "AI 收录";
            string confidence = JsonUtil.Str(_competition, "confidence");
            string text = "资料来源：" + source
                + (string.IsNullOrWhiteSpace(confidence) ? "" : "\r\n置信度：" + confidence)
                + "\r\n更新时间：" + Empty(JsonUtil.Str(_competition, "date_updated_at"), JsonUtil.Str(_competition, "create_time"));
            return TextCard("资料说明", text, "关键时间与规则请以主办方最新通知为准。");
        }

        private RoundedPanel ResourceCard()
        {
            List<Dictionary<string, object>> media = JsonUtil.Rows(_competition, "media");
            FlowLayoutPanel links = new FlowLayoutPanel
            {
                AutoSize = true,
                AutoSizeMode = AutoSizeMode.GrowAndShrink,
                FlowDirection = FlowDirection.TopDown,
                WrapContents = false,
                Width = 270
            };
            if (media.Count == 0)
            {
                links.Controls.Add(new Label { Text = "暂无学习资源", AutoSize = true, ForeColor = Theme.Muted, Font = Theme.Font(8.6F) });
            }
            else
            {
                foreach (Dictionary<string, object> item in media.Take(16))
                {
                    string url = JsonUtil.Str(item, "url");
                    string title = JsonUtil.Str(item, "title");
                    LinkLabel link = new LinkLabel
                    {
                        Text = "· " + UiText.Short(title, 42),
                        Tag = url,
                        AutoSize = false,
                        Height = 34,
                        Width = 268,
                        Font = Theme.Font(8.5F),
                        LinkColor = Theme.PrimaryDark,
                        ActiveLinkColor = Theme.Primary,
                        VisitedLinkColor = Theme.PrimaryDark,
                        Cursor = Cursors.Hand,
                        AutoEllipsis = true
                    };
                    link.Click += (s, e) => OpenUrl(Convert.ToString(link.Tag));
                    links.Controls.Add(link);
                }
            }
            return TextCard("学习资源", "", null, links);
        }

        private RoundedPanel ProcessCard(Dictionary<string, object> item)
        {
            string name = JsonUtil.Str(item, "phase_name");
            if (string.IsNullOrWhiteSpace(name)) name = "未命名赛项";
            List<Dictionary<string, object>> stack = JsonUtil.Rows(item, "tech_stack")
                .Where(x => JsonUtil.Int(x, "level", 1) <= 2)
                .GroupBy(x => JsonUtil.Int(x, "id"))
                .Select(x => x.First())
                .Take(14)
                .ToList();
            string tech = stack.Count == 0
                ? ""
                : string.Join("  ·  ", stack.Select(x => JsonUtil.Str(x, "node_name")).Where(x => !string.IsNullOrWhiteSpace(x)).ToArray());
            string desc = JsonUtil.Str(item, "phase_desc");
            if (string.IsNullOrWhiteSpace(desc)) desc = JsonUtil.Str(item, "check_standard");
            RoundedPanel card = TextCard("赛项 · " + name, Empty(desc, "暂无详细说明"), tech.Length == 0 ? "" : "技术栈：" + tech);
            return card;
        }

        private RoundedPanel TextCard(string title, string body, string footnote, Control extra = null)
        {
            RoundedPanel card = new RoundedPanel
            {
                AutoSize = true,
                AutoSizeMode = AutoSizeMode.GrowAndShrink,
                BackColor = Theme.Surface,
                BorderColor = Theme.Border,
                Padding = new Padding(18),
                Margin = new Padding(0, 0, 0, 10),
                Width = 680
            };
            FlowLayoutPanel stack = new FlowLayoutPanel
            {
                AutoSize = true,
                AutoSizeMode = AutoSizeMode.GrowAndShrink,
                FlowDirection = FlowDirection.TopDown,
                WrapContents = false,
                Width = 640,
                Margin = new Padding(0)
            };
            Label titleLabel = new Label
            {
                Text = title,
                AutoSize = true,
                Font = Theme.Font(11F, FontStyle.Bold),
                ForeColor = Theme.Text,
                Margin = new Padding(0, 0, 0, 8)
            };
            stack.Controls.Add(titleLabel);
            if (!string.IsNullOrWhiteSpace(body))
            {
                Label bodyLabel = new Label
                {
                    Text = body,
                    AutoSize = true,
                    MaximumSize = new Size(640, 0),
                    Font = Theme.Font(9F),
                    ForeColor = Theme.Muted,
                    Margin = new Padding(0, 0, 0, 7)
                };
                stack.Controls.Add(bodyLabel);
            }
            if (!string.IsNullOrWhiteSpace(footnote))
            {
                Label foot = new Label
                {
                    Text = footnote,
                    AutoSize = true,
                    MaximumSize = new Size(640, 0),
                    Font = Theme.Font(8.2F),
                    ForeColor = Theme.Subtle,
                    Margin = new Padding(0)
                };
                stack.Controls.Add(foot);
            }
            if (extra != null)
            {
                extra.Margin = new Padding(0, 6, 0, 0);
                stack.Controls.Add(extra);
            }
            card.Controls.Add(stack);
            card.Tag = stack;
            return card;
        }

        private void AddContentCard(Control card)
        {
            _contentCards.Add(card);
            _content.Controls.Add(card);
        }

        private void AddSidebarCard(Control card)
        {
            _sidebarCards.Add(card);
            _sidebar.Controls.Add(card);
        }

        private void ResizeContent()
        {
            int width = Math.Max(300, _content.ClientSize.Width - SystemInformation.VerticalScrollBarWidth - 12);
            foreach (Control control in _contentCards)
            {
                control.Width = width;
                FlowLayoutPanel stack = control.Tag as FlowLayoutPanel;
                if (stack != null)
                {
                    stack.Width = Math.Max(160, width - 36);
                    foreach (Control child in stack.Controls)
                    {
                        Label label = child as Label;
                        if (label != null && label.MaximumSize.Width > 0)
                            label.MaximumSize = new Size(Math.Max(100, width - 36), 0);
                    }
                }
            }
        }

        private void ResizeSidebar()
        {
            int width = Math.Max(240, _sidebar.ClientSize.Width - SystemInformation.VerticalScrollBarWidth - 12);
            foreach (Control control in _sidebarCards)
            {
                control.Width = width;
                FlowLayoutPanel stack = control.Tag as FlowLayoutPanel;
                if (stack != null)
                {
                    stack.Width = Math.Max(160, width - 36);
                    foreach (Control child in stack.Controls)
                    {
                        Label label = child as Label;
                        if (label != null && label.MaximumSize.Width > 0)
                            label.MaximumSize = new Size(Math.Max(100, width - 36), 0);
                        LinkLabel link = child as LinkLabel;
                        if (link != null) link.Width = Math.Max(100, width - 36);
                    }
                }
            }
        }

        private string BuildMeta()
        {
            return GroupType(JsonUtil.Str(_competition, "type"))
                + "  ·  " + UiText.Month(JsonUtil.Int(_competition, "start_month"))
                + "  ·  " + UiText.Difficulty(JsonUtil.Int(_competition, "difficulty"))
                + "  ·  " + Empty(JsonUtil.Str(_competition, "cycle"), "周期未标注");
        }

        private string BuildTimelineText()
        {
            string timeline = JsonUtil.Str(_competition, "timeline_raw");
            string registration = "";
            if (!string.IsNullOrWhiteSpace(JsonUtil.Str(_competition, "sign_start")) || !string.IsNullOrWhiteSpace(JsonUtil.Str(_competition, "sign_end")))
                registration = "报名：" + Empty(JsonUtil.Str(_competition, "sign_start"), "待定") + " — " + Empty(JsonUtil.Str(_competition, "sign_end"), "待定");
            return Empty(registration, "报名：以官方通知为准") + "\r\n\r\n" + Empty(timeline, "暂未收录详细时间线。");
        }

        private string FirstUrl(params string[] keys)
        {
            foreach (string key in keys)
            {
                string value = JsonUtil.Str(_competition, key);
                if (!string.IsNullOrWhiteSpace(value)) return value;
            }
            return "";
        }

        private void OpenOfficial()
        {
            OpenUrl(FirstUrl("official_url", "source_url"));
        }

        private void OpenAi()
        {
            using (CompetitionAiDialog dialog = new CompetitionAiDialog(_state, JsonUtil.Int(_competition, "id"), JsonUtil.Str(_competition, "name")))
                dialog.ShowDialog(this);
        }

        private async Task GeneratePlanAsync(ModernButton button)
        {
            if (!_state.IsLoggedIn)
            {
                MessageBox.Show("请先登录后再生成备赛计划。", "需要登录", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            button.Enabled = false;
            button.Text = "正在生成…";
            try
            {
                await _state.Api.PostObjectAsync("/schedule/add", new Dictionary<string, object>
                {
                    { "comp_id", JsonUtil.Int(_competition, "id") }
                }, 100);
                MessageBox.Show("备赛计划已生成并加入“日程计划”。", "生成成功", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
            catch (Exception ex)
            {
                MessageBox.Show(ex.Message, "生成失败", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
            finally
            {
                button.Enabled = true;
                button.Text = "生成备赛计划";
            }
        }

        private void OpenUrl(string url)
        {
            if (string.IsNullOrWhiteSpace(url)) return;
            try { System.Diagnostics.Process.Start(url); }
            catch (Exception ex) { MessageBox.Show(ex.Message, "无法打开链接", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private string Empty(string value, string fallback)
        {
            return string.IsNullOrWhiteSpace(value) ? fallback : value;
        }

        private static string GroupType(string type)
        {
            return CompetitionPage.GroupType(type);
        }
    }
}
