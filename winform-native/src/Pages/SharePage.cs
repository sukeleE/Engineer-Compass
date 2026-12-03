using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class SharePage : UserControl, IAppPage
    {
        private readonly AppState _state;
        private readonly DataGridView _grid;
        private readonly ComboBox _sort;
        private readonly RichTextBox _body;
        private readonly Label _detailTitle;
        private readonly Label _detailMeta;
        private readonly ModernButton _create;
        private readonly ModernButton _like;
        private readonly ModernButton _favorite;
        private readonly ModernButton _comment;
        private readonly ModernButton _download;
        private readonly Label _status;
        private readonly List<Dictionary<string, object>> _rows = new List<Dictionary<string, object>>();
        private Dictionary<string, object> _selected;

        public SharePage(AppState state)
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
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 58));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            root.RowStyles.Add(new RowStyle(SizeType.Absolute, 28));

            RoundedPanel toolbar = new RoundedPanel { Dock = DockStyle.Fill, Margin = new Padding(0, 0, 0, 10), Padding = new Padding(14) };
            Label hint = new Label { Text = "资源社区：浏览项目、经验与教程，也可直接发布和讨论。", Font = Theme.Font(8.6F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(16, 18) };
            _sort = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(420, 13),
                Size = new Size(126, 32),
                Font = Theme.Font(8.7F),
                Anchor = AnchorStyles.Top | AnchorStyles.Right
            };
            _sort.Items.AddRange(new object[] { "最新发布", "最多点赞", "最多收藏" });
            _sort.SelectedIndex = 0;
            _sort.SelectedIndexChanged += async (s, e) => await LoadAsync();
            _create = ActionButton("＋ 发布资源", 102);
            _create.Click += async (s, e) => await CreatePostAsync();
            toolbar.Controls.Add(hint);
            toolbar.Controls.Add(_sort);
            toolbar.Controls.Add(_create);
            toolbar.Resize += (s, e) => {
                _create.Left = toolbar.ClientSize.Width - _create.Width - 14;
                _sort.Left = _create.Left - _sort.Width - 8;
            };

            SplitContainer split = new SplitContainer
            {
                Dock = DockStyle.Fill,
                Orientation = Orientation.Vertical,
                SplitterWidth = 8,
                FixedPanel = FixedPanel.Panel1,
                BackColor = Theme.Background
            };
            RoundedPanel listCard = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(12) };
            _grid = Grid();
            _grid.Dock = DockStyle.Fill;
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "title", HeaderText = "资源", FillWeight = 60 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "author", HeaderText = "作者", FillWeight = 22 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "likes", HeaderText = "赞", FillWeight = 10 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "comments", HeaderText = "评论", FillWeight = 10 });
            _grid.SelectionChanged += async (s, e) => await LoadDetailAsync();
            listCard.Controls.Add(_grid);
            split.Panel1.Controls.Add(listCard);

            RoundedPanel detail = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(22) };
            _detailTitle = new Label { Text = "选择一篇资源", Font = Theme.Font(17F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(22, 18) };
            _detailMeta = new Label { Text = "资源正文、附件数量和互动数据会显示在这里。", Font = Theme.Font(8.6F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(24, 49) };
            _body = new RichTextBox
            {
                Location = new Point(22, 84),
                BorderStyle = BorderStyle.None,
                ReadOnly = true,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                Font = Theme.Font(9.2F),
                Anchor = AnchorStyles.Top | AnchorStyles.Bottom | AnchorStyles.Left | AnchorStyles.Right
            };
            Panel actions = new Panel { Height = 54, Dock = DockStyle.Bottom, BackColor = Theme.Surface };
            _like = ActionButton("点赞", 72);
            _like.Left = 0;
            _like.Top = 8;
            _like.Click += async (s, e) => await LikeAsync();
            _favorite = ActionButton("收藏", 72);
            _favorite.Left = 80;
            _favorite.Top = 8;
            _favorite.Click += async (s, e) => await FavoriteAsync();
            _comment = ActionButton("评论", 72);
            _comment.Left = 160;
            _comment.Top = 8;
            _comment.Click += async (s, e) => await CommentAsync();
            _download = ActionButton("下载整包", 94);
            _download.Left = 240;
            _download.Top = 8;
            _download.Click += async (s, e) => await DownloadAsync();
            actions.Controls.AddRange(new Control[] { _like, _favorite, _comment, _download });
            detail.Controls.Add(actions);
            detail.Controls.Add(_body);
            detail.Controls.Add(_detailMeta);
            detail.Controls.Add(_detailTitle);
            detail.Resize += (s, e) => _body.Size = new Size(detail.ClientSize.Width - 44, detail.ClientSize.Height - 154);
            split.Panel2.Controls.Add(detail);

            root.Controls.Add(toolbar, 0, 0);
            root.Controls.Add(split, 0, 1);
            _status = new Label { Text = "正在加载资源社区…", ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Dock = DockStyle.Fill, TextAlign = ContentAlignment.BottomLeft };
            root.Controls.Add(_status, 0, 2);
            Controls.Add(root);

            bool splitReady = false;
            split.SizeChanged += (s, e) => {
                if (!splitReady && split.Width > 900)
                {
                    split.SplitterDistance = Math.Max(320, (int)(split.Width * 0.37));
                    splitReady = true;
                }
            };
        }

        private ModernButton ActionButton(string text, int width)
        {
            ModernButton b = new ModernButton
            {
                Text = text,
                Size = new Size(width, 32),
                Location = new Point(500, 13),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                Font = Theme.Font(8.4F, FontStyle.Bold)
            };
            b.Tag = b.BackColor;
            return b;
        }

        private DataGridView Grid()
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
                RowTemplate = { Height = 50 }
            };
            grid.ColumnHeadersDefaultCellStyle.BackColor = Theme.Surface;
            grid.ColumnHeadersDefaultCellStyle.ForeColor = Theme.Muted;
            grid.ColumnHeadersDefaultCellStyle.Font = Theme.Font(8F, FontStyle.Bold);
            grid.ColumnHeadersHeight = 36;
            grid.DefaultCellStyle.BackColor = Theme.Surface;
            grid.DefaultCellStyle.ForeColor = Theme.Text;
            grid.DefaultCellStyle.SelectionBackColor = Theme.PrimarySoft;
            grid.DefaultCellStyle.SelectionForeColor = Theme.PrimaryDark;
            return grid;
        }

        public async Task LoadAsync()
        {
            _status.Text = "正在加载资源社区…";
            try
            {
                string sort = _sort.SelectedIndex == 1 ? "hot" : (_sort.SelectedIndex == 2 ? "fav" : "new");
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/share/posts?sort=" + sort + "&page=1&size=30");
                _rows.Clear();
                _rows.AddRange(JsonUtil.Rows(result, "rows"));
                _grid.Rows.Clear();
                foreach (Dictionary<string, object> row in _rows)
                {
                    string author = JsonUtil.Str(row, "nickname");
                    if (string.IsNullOrWhiteSpace(author)) author = JsonUtil.Str(row, "username");
                    int idx = _grid.Rows.Add(
                        JsonUtil.Str(row, "title"),
                        author,
                        JsonUtil.Int(row, "like_count"),
                        JsonUtil.Int(row, "comment_count")
                    );
                    _grid.Rows[idx].Tag = row;
                }
                _status.Text = "共 " + _rows.Count + " 篇资源";
                if (_grid.Rows.Count > 0)
                {
                    _grid.Rows[0].Selected = true;
                    _grid.CurrentCell = _grid.Rows[0].Cells[0];
                    await LoadDetailAsync();
                }
                else
                {
                    _detailTitle.Text = "还没有资源";
                    _detailMeta.Text = "点击右上角发布第一篇项目资源。";
                    _body.Clear();
                }
            }
            catch (Exception ex)
            {
                _status.Text = "加载失败：" + ex.Message;
            }
        }

        private async Task LoadDetailAsync()
        {
            if (_grid.SelectedRows.Count == 0) return;
            Dictionary<string, object> row = _grid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (row == null) return;
            try
            {
                _selected = await _state.Api.GetObjectAsync("/share/posts/" + JsonUtil.Int(row, "id"));
                Dictionary<string, object> post = JsonUtil.Dict(_selected, "post");
                if (post.Count == 0) post = JsonUtil.Dict(_selected, "data");
                if (post.Count == 0) post = row;
                string author = FirstNonEmpty(JsonUtil.Str(post, "nickname"), JsonUtil.Str(post, "username"));
                _detailTitle.Text = JsonUtil.Str(post, "title");
                _detailMeta.Text = author + "  ·  赞 " + JsonUtil.Int(post, "like_count")
                    + "  ·  收藏 " + JsonUtil.Int(post, "fav_count")
                    + "  ·  评论 " + JsonUtil.Int(post, "comment_count")
                    + "  ·  附件 " + JsonUtil.Int(post, "file_count");
                _body.Clear();
                string summary = JsonUtil.Str(post, "summary");
                if (!string.IsNullOrWhiteSpace(summary))
                    Append(_body, summary + "\r\n\r\n", Theme.Font(9.8F, FontStyle.Bold), Theme.PrimaryDark);
                Append(_body, CleanMarkdown(JsonUtil.Str(post, "content")), Theme.Font(9.2F), Theme.Text);
                List<string> tags = JsonUtil.Strings(post, "tags");
                if (tags.Count > 0) Append(_body, "\r\n\r\n标签  " + string.Join("  ·  ", tags.ToArray()), Theme.Font(8.5F), Theme.Muted);
            }
            catch { }
        }

        private async Task CreatePostAsync()
        {
            if (!_state.IsLoggedIn)
            {
                MessageBox.Show("请先登录再发布资源。", "需要登录", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            using (CreateSharePostDialog dialog = new CreateSharePostDialog())
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    List<string> tags = new List<string>();
                    foreach (string item in dialog.Tags.Split(new[] { ',', '，', ' ' }, StringSplitOptions.RemoveEmptyEntries))
                        tags.Add(item.Trim());
                    await _state.Api.PostObjectAsync("/share/posts", new Dictionary<string, object>
                    {
                        { "title", dialog.TitleText },
                        { "summary", dialog.Summary },
                        { "content", dialog.Content },
                        { "tags", tags },
                        { "is_public", dialog.IsPublic ? 1 : 0 }
                    });
                    await LoadAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "发布失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task LikeAsync()
        {
            if (_selected == null) return;
            try
            {
                await _state.Api.PostObjectAsync("/share/posts/" + JsonUtil.Int(_selected, "id") + "/like", new Dictionary<string, object>());
                await LoadDetailAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "操作失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task FavoriteAsync()
        {
            if (_selected == null) return;
            try
            {
                await _state.Api.PostObjectAsync("/share/posts/" + JsonUtil.Int(_selected, "id") + "/fav", new Dictionary<string, object>());
                await LoadDetailAsync();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "操作失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task CommentAsync()
        {
            if (_selected == null) return;
            using (TextPromptDialog dialog = new TextPromptDialog("发表评论", "评论内容", "写下你的问题或建议"))
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    await _state.Api.PostObjectAsync("/share/posts/" + JsonUtil.Int(_selected, "id") + "/comments", new Dictionary<string, object> { { "content", dialog.Value } });
                    await LoadDetailAsync();
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "评论失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private async Task DownloadAsync()
        {
            if (_selected == null) return;
            using (SaveFileDialog dialog = new SaveFileDialog { Title = "下载资源整包", FileName = JsonUtil.Str(_selected, "title") + ".zip" })
            {
                if (dialog.ShowDialog(FindForm()) != DialogResult.OK) return;
                try
                {
                    byte[] bytes = await _state.Api.GetBytesAsync("/share/posts/" + JsonUtil.Int(_selected, "id") + "/zip", 180);
                    File.WriteAllBytes(dialog.FileName, bytes);
                    _status.Text = "资源已下载：" + Path.GetFileName(dialog.FileName);
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "下载失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private string CleanMarkdown(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return "（暂无正文）";
            string clean = Regex.Replace(text, "!\\[[^\\]]*\\]\\([^\\)]*\\)", "[图片]");
            clean = Regex.Replace(clean, "\\[([^\\]]+)\\]\\([^\\)]*\\)", "$1");
            clean = Regex.Replace(clean, "[#*_>`~]+", "");
            return clean.Trim();
        }

        private string FirstNonEmpty(params string[] values)
        {
            foreach (string value in values) if (!string.IsNullOrWhiteSpace(value)) return value;
            return "";
        }

        private void Append(RichTextBox box, string text, Font font, Color color)
        {
            int start = box.TextLength;
            box.AppendText(text);
            box.Select(start, text.Length);
            box.SelectionFont = font;
            box.SelectionColor = color;
            box.SelectionStart = box.TextLength;
            box.SelectionLength = 0;
        }
    }
}
