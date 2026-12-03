using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class ManualPage : UserControl, IAppPage
    {
        private readonly AppState _state;
        private readonly TextBox _search;
        private readonly ComboBox _role;
        private readonly ComboBox _platform;
        private readonly ListBox _categoryList;
        private readonly Panel _contentHost;
        private readonly Label _status;
        private Dictionary<string, object> _content;
        private List<Dictionary<string, object>> _categories;
        private List<Dictionary<string, object>> _articles;
        private List<Dictionary<string, object>> _audiences;
        private List<Dictionary<string, object>> _platforms;
        private List<string> _bookmarks;
        private Dictionary<string, object> _currentArticle;

        public ManualPage(AppState state)
        {
            _state = state;
            Dock = DockStyle.Fill;
            BackColor = Theme.Background;

            TableLayoutPanel root = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 3, BackColor = Theme.Background };
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 60));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));

            RoundedPanel toolbar = new RoundedPanel { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 0, 10), Padding = new Padding(12) };
            _search = new PlaceholderBox
            {
                PlaceholderText = "搜索功能、按钮或问题",
                Location = new Point(14, 13),
                Size = new Size(380, 32),
                Font = Theme.Font(9F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface
            };
            _role = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(408, 13), Size = new Size(150, 32), Font = Theme.Font(8.7F) };
            _platform = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(570, 13), Size = new Size(125, 32), Font = Theme.Font(8.7F) };
            toolbar.Controls.AddRange(new Control[] { _search, _role, _platform });
            _search.TextChanged += (s, e) => RenderHomeOrList();
            _role.SelectedIndexChanged += (s, e) => RenderHomeOrList();
            _platform.SelectedIndexChanged += (s, e) => RenderHomeOrList();

            SplitContainer split = new SplitContainer { Dock = DockStyle.Fill, Orientation = Orientation.Vertical, SplitterWidth = 8, FixedPanel = FixedPanel.Panel1, BackColor = Theme.Background };
            RoundedPanel sideCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(14), Margin = new Padding(0, 0, 10, 0) };
            Label sideTitle = new Label { Text = "说明目录", Font = Theme.Font(11F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(14, 14) };
            Label sideSub = new Label { Text = "按模块查找", Font = Theme.Font(8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(14, 39) };
            _categoryList = new ListBox
            {
                Location = new Point(12, 70),
                Size = new Size(210, 430),
                BorderStyle = BorderStyle.None,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9F),
                ItemHeight = 38,
                IntegralHeight = false,
                DrawMode = DrawMode.OwnerDrawFixed,
                Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right
            };
            _categoryList.DrawItem += (s, e) => {
                if (e.Index < 0) return;
                bool selected = (e.State & DrawItemState.Selected) == DrawItemState.Selected;
                using (SolidBrush bg = new SolidBrush(selected ? Theme.PrimarySoft : Theme.Surface))
                    e.Graphics.FillRectangle(bg, e.Bounds);
                using (SolidBrush fg = new SolidBrush(selected ? Theme.PrimaryDark : Theme.Text))
                using (Font normal = Theme.Font(9F))
                using (Font bold = Theme.Font(9F, FontStyle.Bold))
                    e.Graphics.DrawString(Convert.ToString(_categoryList.Items[e.Index]), selected ? bold : normal, fg, e.Bounds.Left + 10, e.Bounds.Top + 6);
            };
            _categoryList.SelectedIndexChanged += (s, e) => RenderHomeOrList();
            sideCard.Resize += (s, e) => _categoryList.Size = new Size(sideCard.ClientSize.Width - 24, sideCard.ClientSize.Height - 84);
            sideCard.Controls.Add(_categoryList);
            sideCard.Controls.Add(sideSub);
            sideCard.Controls.Add(sideTitle);
            split.Panel1.Controls.Add(sideCard);

            _contentHost = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Background, AutoScroll = true };
            split.Panel2.Controls.Add(_contentHost);
            root.Controls.Add(toolbar, 0, 0);
            root.Controls.Add(split, 0, 1);
            _status = new Label { Text = "使用说明书", ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Dock = DockStyle.Fill, TextAlign = ContentAlignment.BottomLeft };
            root.Controls.Add(_status, 0, 2);
            Controls.Add(root);

            bool splitReady = false;
            split.SizeChanged += (s, e) => {
                if (!splitReady && split.Width > 700)
                {
                    split.SplitterDistance = 236;
                    splitReady = true;
                }
            };
            LoadContent();
        }

        public Task LoadAsync()
        {
            return Task.CompletedTask;
        }

        private void LoadContent()
        {
            try
            {
                string path = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "assets", "manual-content.json");
                _content = JsonUtil.ParseObject(File.ReadAllText(path, Encoding.UTF8));
                _categories = JsonUtil.Rows(_content, "categories");
                _articles = JsonUtil.Rows(_content, "articles");
                _audiences = JsonUtil.Rows(_content, "audiences");
                _platforms = JsonUtil.Rows(_content, "platforms");
                _bookmarks = LoadBookmarks();
                _role.Items.Clear();
                _role.Items.Add("全部角色");
                foreach (Dictionary<string, object> row in _audiences)
                    if (JsonUtil.Str(row, "id") != "all") _role.Items.Add(JsonUtil.Str(row, "label"));
                _role.SelectedIndex = 0;
                _platform.Items.Clear();
                _platform.Items.Add("全部端");
                foreach (Dictionary<string, object> row in _platforms)
                    if (JsonUtil.Str(row, "id") != "all") _platform.Items.Add(JsonUtil.Str(row, "label"));
                _platform.SelectedIndex = 0;
                _categoryList.Items.Clear();
                _categoryList.Items.Add("说明首页");
                foreach (Dictionary<string, object> cat in _categories)
                    _categoryList.Items.Add(JsonUtil.Str(cat, "title") + "  ·  " + CountCategory(JsonUtil.Str(cat, "id")));
                _categoryList.SelectedIndex = 0;
                _status.Text = _articles.Count + " 篇说明 · " + _categories.Count + " 个分类 · 与网页版内容同源";
            }
            catch (Exception ex)
            {
                _status.Text = "说明书加载失败：" + ex.Message;
            }
        }

        private int CountCategory(string id)
        {
            return _articles == null ? 0 : _articles.Count(x => JsonUtil.Str(x, "category") == id);
        }

        private void RenderHomeOrList()
        {
            if (_contentHost == null || _articles == null) return;
            _contentHost.SuspendLayout();
            _contentHost.Controls.Clear();
            string keyword = _search.Text.Trim();
            int catIndex = _categoryList.SelectedIndex;
            bool showHome = catIndex <= 0 && string.IsNullOrWhiteSpace(keyword);
            if (showHome) RenderHome();
            else RenderArticleList(catIndex, keyword);
            _contentHost.ResumeLayout();
        }

        private void RenderHome()
        {
            RoundedPanel hero = new RoundedPanel { Dock = DockStyle.Top, Height = 174, BackColor = Theme.Surface, Margin = new Padding(0, 0, 0, 12), Padding = new Padding(24) };
            Label eyebrow = new Label { Text = "帮助中心 · " + JsonUtil.Str(JsonUtil.Dict(_content, "manual"), "version"), ForeColor = Theme.Primary, Font = Theme.Font(8F, FontStyle.Bold), AutoSize = true, Location = new Point(24, 20) };
            Label title = new Label { Text = "工科竞赛导航使用说明书", ForeColor = Theme.Text, Font = Theme.Font(24F, FontStyle.Bold), AutoSize = true, Location = new Point(22, 46) };
            Label desc = new Label
            {
                Text = JsonUtil.Str(JsonUtil.Dict(_content, "manual"), "description"),
                ForeColor = Theme.Muted,
                Font = Theme.Font(9F),
                AutoSize = false,
                Size = new Size(700, 44),
                Location = new Point(25, 90)
            };
            Label stats = new Label
            {
                Text = _articles.Count + " 篇完整说明   ·   覆盖网页端与微信小程序   ·   负责人、管理员专章",
                ForeColor = Theme.PrimaryDark,
                Font = Theme.Font(8.6F, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(25, 140)
            };
            hero.Controls.AddRange(new Control[] { eyebrow, title, desc, stats });
            hero.Resize += (s, e) => {
                desc.Width = Math.Max(220, hero.ClientSize.Width - 50);
                desc.Height = MeasureWrappedHeight(desc.Text, desc.Font, desc.Width);
                stats.Top = desc.Bottom + 10;
                hero.Height = Math.Max(174, stats.Bottom + 18);
            };
            AppendDock(hero);

            FlowLayoutPanel cats = new FlowLayoutPanel { Dock = DockStyle.Top, Height = 420, AutoScroll = false, FlowDirection = FlowDirection.LeftToRight, WrapContents = true, Padding = new Padding(0, 6, 0, 0) };
            foreach (Dictionary<string, object> cat in _categories) cats.Controls.Add(CategoryCard(cat));
            AppendDock(cats);

            Label featuredTitle = new Label { Text = "高频说明", Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(4, 10, 0, 10) };
            AppendDock(featuredTitle);
            foreach (Dictionary<string, object> article in _articles.Where(x => JsonUtil.Bool(x, "featured")).Take(6))
                AppendDock(ArticleRow(article));
        }

        private Control CategoryCard(Dictionary<string, object> cat)
        {
            Color color = CategoryColor(cat);
            RoundedPanel card = new RoundedPanel { Size = new Size(288, 126), Margin = new Padding(0, 0, 10, 10), BorderColor = Theme.Border, Cursor = Cursors.Hand };
            Label bar = new Label { BackColor = color, Size = new Size(4, 62), Location = new Point(0, 17) };
            Label title = new Label { Text = JsonUtil.Str(cat, "title"), Font = Theme.Font(10.5F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(16, 14) };
            Label desc = new Label { Text = JsonUtil.Str(cat, "description"), Font = Theme.Font(8.5F), ForeColor = Theme.Muted, AutoSize = true, MaximumSize = new Size(250, 0), Location = new Point(17, 43) };
            Label count = new Label { Text = CountCategory(JsonUtil.Str(cat, "id")) + " 篇说明  ›", Font = Theme.Font(8.3F), ForeColor = color, AutoSize = true, Location = new Point(17, 96) };
            EventHandler click = (s, e) => {
                int index = _categories.IndexOf(cat) + 1;
                if (index >= 0 && index < _categoryList.Items.Count) _categoryList.SelectedIndex = index;
            };
            card.Click += click; title.Click += click; desc.Click += click; count.Click += click;
            card.Controls.AddRange(new Control[] { bar, title, desc, count });
            card.Resize += (s, e) => {
                desc.MaximumSize = new Size(Math.Max(160, card.ClientSize.Width - 38), 0);
                count.Top = Math.Max(90, desc.Bottom + 5);
                card.Height = Math.Max(126, count.Bottom + 12);
            };
            return card;
        }

        private void RenderArticleList(int catIndex, string keyword)
        {
            string categoryId = catIndex > 0 && catIndex - 1 < _categories.Count ? JsonUtil.Str(_categories[catIndex - 1], "id") : "";
            string roleLabel = Convert.ToString(_role.SelectedItem);
            string roleId = _audiences == null ? "" : JsonUtil.Str(_audiences.FirstOrDefault(x => JsonUtil.Str(x, "label") == roleLabel) ?? new Dictionary<string, object>(), "id");
            string platformLabel = Convert.ToString(_platform.SelectedItem);
            string platformId = _platforms == null ? "" : JsonUtil.Str(_platforms.FirstOrDefault(x => JsonUtil.Str(x, "label") == platformLabel) ?? new Dictionary<string, object>(), "id");
            List<Dictionary<string, object>> rows = _articles.Where(row =>
            {
                if (!string.IsNullOrWhiteSpace(categoryId) && JsonUtil.Str(row, "category") != categoryId) return false;
                if (roleId != "all" && !string.IsNullOrWhiteSpace(roleId) && !JsonUtil.Strings(row, "audiences").Contains(roleId)) return false;
                if (platformId != "all" && !string.IsNullOrWhiteSpace(platformId) && !JsonUtil.Strings(row, "platforms").Contains(platformId)) return false;
                if (!string.IsNullOrWhiteSpace(keyword)) return ArticleText(row).ToLowerInvariant().Contains(keyword.ToLowerInvariant());
                return true;
            }).ToList();

            Label title = new Label
            {
                Text = string.IsNullOrWhiteSpace(keyword) ? (catIndex > 0 ? Convert.ToString(_categoryList.SelectedItem).Split('·')[0].Trim() : "搜索结果") : "“" + keyword + "”的搜索结果",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Dock = DockStyle.Top,
                Padding = new Padding(2, 8, 0, 14)
            };
            AppendDock(title);
            foreach (Dictionary<string, object> article in rows) AppendDock(ArticleRow(article));
            if (rows.Count == 0)
            {
                Label empty = new Label { Text = "没有找到匹配的说明，试试更短的关键词。", ForeColor = Theme.Muted, Font = Theme.Font(10F), AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(10, 30, 0, 0) };
                AppendDock(empty);
            }
        }

        private Control ArticleRow(Dictionary<string, object> article)
        {
            RoundedPanel row = new RoundedPanel { Dock = DockStyle.Top, Height = 94, Margin = new Padding(0, 0, 0, 8), BorderColor = Theme.Border, Cursor = Cursors.Hand };
            Dictionary<string, object> cat = _categories.FirstOrDefault(x => JsonUtil.Str(x, "id") == JsonUtil.Str(article, "category"));
            Color color = cat == null ? Theme.Primary : CategoryColor(cat);
            Label bar = new Label { BackColor = color, Size = new Size(4, 50), Location = new Point(0, 11) };
            Label title = new Label { Text = JsonUtil.Str(article, "title"), Font = Theme.Font(10.5F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(18, 13) };
            Label meta = new Label
            {
                Text = (cat == null ? "" : JsonUtil.Str(cat, "title") + " · ") + JsonUtil.Int(article, "readMinutes") + " 分钟 · " + JsonUtil.Str(article, "updated"),
                Font = Theme.Font(8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(20, 40)
            };
            Label summary = new Label
            {
                Text = JsonUtil.Str(article, "summary"),
                Font = Theme.Font(8.4F),
                ForeColor = Theme.Muted,
                AutoSize = false,
                Size = new Size(650, 30),
                Location = new Point(20, 58)
            };
            Label arrow = new Label { Text = "›", Font = Theme.Font(18F), ForeColor = Theme.Subtle, AutoSize = true, Anchor = AnchorStyles.Top | AnchorStyles.Right, Location = new Point(760, 25) };
            EventHandler click = (s, e) => ShowArticle(article);
            row.Click += click; title.Click += click; meta.Click += click; summary.Click += click; arrow.Click += click;
            row.Resize += (s, e) => {
                arrow.Left = row.ClientSize.Width - 30;
                summary.Width = Math.Max(180, row.ClientSize.Width - 80);
            };
            row.Controls.AddRange(new Control[] { bar, title, meta, summary, arrow });
            return row;
        }

        private void ShowArticle(Dictionary<string, object> article)
        {
            _currentArticle = article;
            _contentHost.SuspendLayout();
            _contentHost.Controls.Clear();
            Dictionary<string, object> cat = _categories.FirstOrDefault(x => JsonUtil.Str(x, "id") == JsonUtil.Str(article, "category"));
            Color color = cat == null ? Theme.Primary : CategoryColor(cat);
            RoundedPanel head = new RoundedPanel { Dock = DockStyle.Top, Height = 216, BorderColor = Theme.Border, Padding = new Padding(24) };
            LinkLabel back = new LinkLabel { Text = "← 返回说明", AutoSize = true, Location = new Point(22, 14), LinkColor = Theme.Muted };
            back.LinkClicked += (s, e) => RenderHomeOrList();
            Label category = new Label { Text = cat == null ? "说明" : JsonUtil.Str(cat, "title"), ForeColor = color, Font = Theme.Font(8.2F, FontStyle.Bold), AutoSize = true, Location = new Point(24, 45) };
            Label title = new Label { Text = JsonUtil.Str(article, "title"), ForeColor = Theme.Text, Font = Theme.Font(21F, FontStyle.Bold), AutoSize = false, Size = new Size(780, 48), Location = new Point(22, 68) };
            Label summary = new Label { Text = JsonUtil.Str(article, "summary"), ForeColor = Theme.Muted, Font = Theme.Font(9F), AutoSize = false, Size = new Size(830, 44), Location = new Point(24, 120) };
            Label meta = new Label { Text = "约 " + JsonUtil.Int(article, "readMinutes") + " 分钟  ·  更新于 " + JsonUtil.Str(article, "updated"), ForeColor = Theme.Subtle, Font = Theme.Font(8.2F), AutoSize = true, Location = new Point(24, 176) };
            ModernButton bookmark = new ModernButton
            {
                Text = _bookmarks.Contains(JsonUtil.Str(article, "id")) ? "★ 已收藏" : "☆ 收藏",
                Size = new Size(88, 32),
                BackColor = Theme.Surface,
                ForeColor = Theme.Primary,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border,
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Location = new Point(820, 18)
            };
            bookmark.Tag = bookmark.BackColor;
            bookmark.Click += (s, e) => {
                ToggleBookmark(JsonUtil.Str(article, "id"));
                bookmark.Text = _bookmarks.Contains(JsonUtil.Str(article, "id")) ? "★ 已收藏" : "☆ 收藏";
            };
            head.Resize += (s, e) => {
                bookmark.Left = head.ClientSize.Width - bookmark.Width - 22;
                int width = Math.Max(280, head.ClientSize.Width - 48);
                title.Width = width;
                title.Height = Math.Max(48, MeasureWrappedHeight(title.Text, title.Font, width));
                summary.Top = title.Bottom + 4;
                summary.Width = width;
                summary.Height = Math.Max(40, MeasureWrappedHeight(summary.Text, summary.Font, width));
                meta.Top = summary.Bottom + 6;
                head.Height = Math.Max(216, meta.Bottom + 18);
            };
            head.Controls.AddRange(new Control[] { back, bookmark, category, title, summary, meta });
            AppendDock(head);

            Label lead = new Label
            {
                Text = JsonUtil.Str(article, "intro"),
                ForeColor = Theme.Text,
                Font = Theme.Font(9.4F),
                AutoSize = false,
                Size = new Size(850, 58),
                Dock = DockStyle.Top,
                Padding = new Padding(18, 10, 18, 10),
                BackColor = Theme.PrimarySoft,
                Margin = new Padding(0, 0, 0, 10)
            };
            lead.Resize += (s, e) => lead.Height = Math.Max(58, MeasureWrappedHeight(lead.Text, lead.Font, lead.Width - 36) + 20);
            AppendDock(lead);

            foreach (Dictionary<string, object> section in JsonUtil.Rows(article, "sections"))
            {
                AppendDock(SectionBlock(section));
            }
            List<Dictionary<string, object>> faqs = JsonUtil.Rows(article, "faqs");
            if (faqs.Count > 0)
            {
                Label faqTitle = new Label { Text = "常见问题", Font = Theme.Font(15F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(2, 20, 0, 10) };
                AppendDock(faqTitle);
                foreach (Dictionary<string, object> faq in faqs)
                {
                    RoundedPanel f = new RoundedPanel { Dock = DockStyle.Top, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, MinimumSize = new Size(0, 70), BorderColor = Theme.Border, Padding = new Padding(16, 10, 16, 10) };
                    FlowLayoutPanel faqBody = new FlowLayoutPanel { Dock = DockStyle.Top, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, FlowDirection = FlowDirection.TopDown, WrapContents = false };
                    Label q = new Label { Text = "Q  " + JsonUtil.Str(faq, "q"), Font = Theme.Font(9F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, MaximumSize = new Size(820, 0), Margin = new Padding(0, 0, 0, 5) };
                    Label a = new Label { Text = JsonUtil.Str(faq, "a"), Font = Theme.Font(8.6F), ForeColor = Theme.Muted, AutoSize = true, MaximumSize = new Size(820, 0), Margin = new Padding(0) };
                    faqBody.Controls.Add(q);
                    faqBody.Controls.Add(a);
                    faqBody.Resize += (s, e) => {
                        int width = Math.Max(220, faqBody.ClientSize.Width - 2);
                        q.MaximumSize = new Size(width, 0);
                        a.MaximumSize = new Size(width, 0);
                    };
                    f.Controls.Add(faqBody);
                    AppendDock(f);
                }
            }
            _contentHost.ResumeLayout();
        }

        private void AppendDock(Control control)
        {
            _contentHost.Controls.Add(control);
            _contentHost.Controls.SetChildIndex(control, 0);
        }

        private Control SectionBlock(Dictionary<string, object> section)
        {
            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Top, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, MinimumSize = new Size(0, 80), BorderColor = Theme.Border, Padding = new Padding(18, 14, 18, 14), Margin = new Padding(0, 8, 0, 8) };
            Label title = new Label { Text = JsonUtil.Str(section, "title"), Font = Theme.Font(13F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Dock = DockStyle.Top, Padding = new Padding(0, 0, 0, 10) };
            FlowLayoutPanel body = new FlowLayoutPanel { Dock = DockStyle.Top, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, FlowDirection = FlowDirection.TopDown, WrapContents = false, Padding = new Padding(0) };
            foreach (Dictionary<string, object> block in JsonUtil.Rows(section, "blocks"))
            {
                string type = JsonUtil.Str(block, "type");
                if (type == "paragraph")
                {
                    body.Controls.Add(BlockLabel(JsonUtil.Str(block, "text"), false));
                }
                else if (type == "bullets" || type == "steps")
                {
                    int n = 1;
                    foreach (Dictionary<string, object> item in JsonUtil.Rows(block, "items"))
                    {
                        string text = type == "steps"
                            ? n + ". " + JsonUtil.Str(item, "title") + "\n    " + JsonUtil.Str(item, "text")
                            : "• " + (string.IsNullOrWhiteSpace(JsonUtil.Str(item, "title")) ? "" : JsonUtil.Str(item, "title") + "：") + JsonUtil.Str(item, "text");
                        body.Controls.Add(BlockLabel(text, type == "steps"));
                        n++;
                    }
                }
                else if (type == "callout")
                {
                    Label c = BlockLabel((string.IsNullOrWhiteSpace(JsonUtil.Str(block, "title")) ? "" : JsonUtil.Str(block, "title") + "\n") + JsonUtil.Str(block, "text"), false);
                    c.BackColor = JsonUtil.Str(block, "tone") == "danger" ? Theme.DangerSoft : (JsonUtil.Str(block, "tone") == "warn" ? Theme.AccentSoft : Theme.PrimarySoft);
                    c.Padding = new Padding(10);
                    body.Controls.Add(c);
                }
                else if (type == "table")
                {
                    StringBuilder sb = new StringBuilder();
                    foreach (Dictionary<string, object> row in new List<Dictionary<string, object>> { }) { }
                    sb.AppendLine(string.Join("  |  ", JsonUtil.Strings(block, "headers")));
                    object[] rows = JsonUtil.Get(block, "rows") as object[];
                    if (rows != null)
                    {
                        foreach (object rowObj in rows)
                        {
                            object[] cells = rowObj as object[];
                            if (cells != null) sb.AppendLine(string.Join("  |  ", cells.Select(x => Convert.ToString(x))));
                        }
                    }
                    body.Controls.Add(BlockLabel(sb.ToString(), false));
                }
            }
            body.Resize += (s, e) => {
                int width = Math.Max(220, body.ClientSize.Width - 4);
                foreach (Control c in body.Controls)
                {
                    c.Width = width;
                    Label label = c as Label;
                    if (label != null) label.MaximumSize = new Size(width, 0);
                }
            };
            card.Controls.Add(body);
            card.Controls.Add(title);
            return card;
        }

        private Label BlockLabel(string text, bool mono)
        {
            return new Label
            {
                Text = text,
                AutoSize = true,
                MaximumSize = new Size(800, 0),
                Width = 800,
                Font = Theme.Font(mono ? 8.7F : 9F, mono ? FontStyle.Regular : FontStyle.Regular),
                ForeColor = Theme.Muted,
                Margin = new Padding(0, 0, 0, 8)
            };
        }

        private int MeasureWrappedHeight(string text, Font font, int width)
        {
            if (string.IsNullOrWhiteSpace(text)) return font.Height + 4;
            Size measured = TextRenderer.MeasureText(
                text,
                font,
                new Size(Math.Max(80, width), int.MaxValue),
                TextFormatFlags.WordBreak | TextFormatFlags.NoPadding);
            return Math.Max(font.Height + 4, measured.Height + 4);
        }

        private string ArticleText(Dictionary<string, object> article)
        {
            StringBuilder sb = new StringBuilder();
            sb.Append(JsonUtil.Str(article, "title")).Append(' ').Append(JsonUtil.Str(article, "summary")).Append(' ').Append(JsonUtil.Str(article, "intro"));
            foreach (Dictionary<string, object> section in JsonUtil.Rows(article, "sections"))
            {
                sb.Append(' ').Append(JsonUtil.Str(section, "title"));
                foreach (Dictionary<string, object> block in JsonUtil.Rows(section, "blocks"))
                {
                    sb.Append(' ').Append(JsonUtil.Str(block, "title")).Append(' ').Append(JsonUtil.Str(block, "text"));
                    foreach (Dictionary<string, object> item in JsonUtil.Rows(block, "items"))
                        sb.Append(' ').Append(JsonUtil.Str(item, "title")).Append(' ').Append(JsonUtil.Str(item, "text"));
                }
            }
            foreach (Dictionary<string, object> faq in JsonUtil.Rows(article, "faqs"))
                sb.Append(' ').Append(JsonUtil.Str(faq, "q")).Append(' ').Append(JsonUtil.Str(faq, "a"));
            return sb.ToString();
        }

        private Color CategoryColor(Dictionary<string, object> category)
        {
            Color[] palette = { Theme.Primary, Theme.Accent, Theme.Muted, Theme.Danger };
            int index = category == null ? 0 : _categories.IndexOf(category);
            return palette[Math.Max(0, index) % palette.Length];
        }

        private List<string> LoadBookmarks()
        {
            try
            {
                string path = BookmarkPath();
                return File.Exists(path) ? File.ReadAllLines(path).Where(x => !string.IsNullOrWhiteSpace(x)).ToList() : new List<string>();
            }
            catch { return new List<string>(); }
        }

        private void ToggleBookmark(string id)
        {
            if (_bookmarks.Contains(id)) _bookmarks.Remove(id);
            else _bookmarks.Add(id);
            try { File.WriteAllLines(BookmarkPath(), _bookmarks); } catch { }
        }

        private string BookmarkPath()
        {
            string dir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "data");
            Directory.CreateDirectory(dir);
            return Path.Combine(dir, "manual-bookmarks.txt");
        }
    }
}
