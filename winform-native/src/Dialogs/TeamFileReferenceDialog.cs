using System;
using System.Collections.Generic;
using System.Drawing;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class TeamFileReferenceDialog : Form
    {
        private readonly AppState _state;
        private readonly int _teamId;
        private readonly DataGridView _resourceGrid;
        private readonly TextBox _feishuUrl;
        private readonly TextBox _feishuName;
        private readonly Label _status;

        public TeamFileReferenceDialog(AppState state, int teamId)
        {
            _state = state;
            _teamId = teamId;
            Text = "引用资源到小组";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(820, 600);
            MinimumSize = new Size(700, 500);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 76, Padding = new Padding(24, 14, 24, 8) };
            Label title = new Label
            {
                Text = "引用资源到小组",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 14)
            };
            Label sub = new Label
            {
                Text = "站内资源不复制文件；飞书资源保存为受飞书权限控制的外链。",
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 46)
            };
            header.Controls.Add(title);
            header.Controls.Add(sub);

            TabControl tabs = new TabControl
            {
                Dock = DockStyle.Fill,
                Font = Theme.Font(9.2F, FontStyle.Bold),
                Padding = new Point(18, 6)
            };
            TabPage resourcePage = new TabPage("我的资源库") { BackColor = Theme.Surface };
            _resourceGrid = Grid();
            _resourceGrid.Dock = DockStyle.Fill;
            _resourceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "文件", FillWeight = 55 });
            _resourceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "size", HeaderText = "大小", FillWeight = 18 });
            _resourceGrid.Columns.Add(new DataGridViewTextBoxColumn { Name = "date", HeaderText = "上传时间", FillWeight = 27 });
            Panel resourceTools = new Panel { Dock = DockStyle.Bottom, Height = 56, Padding = new Padding(16, 11, 16, 8) };
            ModernButton refresh = Btn("刷新资源", 88, false);
            refresh.Click += async (s, e) => await LoadResourcesAsync();
            ModernButton reference = Btn("引用选中资源", 108, true);
            reference.Click += async (s, e) => await ReferenceResourceAsync();
            resourceTools.Controls.Add(refresh);
            resourceTools.Controls.Add(reference);
            resourcePage.Controls.Add(_resourceGrid);
            resourcePage.Controls.Add(resourceTools);

            TabPage feishuPage = new TabPage("飞书链接") { BackColor = Theme.Surface, Padding = new Padding(22) };
            Label urlLabel = LabelAt("飞书文档 / 表格 / 云盘链接", 22, 26);
            _feishuUrl = new PlaceholderBox
            {
                PlaceholderText = "https://...feishu.cn/docx/...",
                Location = new Point(22, 49),
                Size = new Size(690, 34),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right,
                Font = Theme.Font(9.2F)
            };
            Label nameLabel = LabelAt("显示名称", 22, 104);
            _feishuName = new PlaceholderBox
            {
                PlaceholderText = "例如：电赛方案 v2",
                Location = new Point(22, 127),
                Size = new Size(420, 34),
                Font = Theme.Font(9.2F)
            };
            Label hint = new Label
            {
                Text = "支持 docx、docs、sheets、wiki、slides、base、mindnotes、drive folder 和 file 链接。",
                Font = Theme.Font(8.4F),
                ForeColor = Theme.Muted,
                AutoSize = false,
                Size = new Size(690, 38),
                Location = new Point(22, 178)
            };
            ModernButton feishuRef = Btn("引用飞书资源", 108, true);
            feishuRef.Location = new Point(22, 232);
            feishuRef.Click += async (s, e) => await ReferenceFeishuAsync();
            ModernButton feishuImport = Btn("导入飞书内容", 108, false);
            feishuImport.Location = new Point(138, 232);
            feishuImport.Click += async (s, e) => await ImportFeishuAsync();
            feishuPage.Controls.Add(urlLabel);
            feishuPage.Controls.Add(_feishuUrl);
            feishuPage.Controls.Add(nameLabel);
            feishuPage.Controls.Add(_feishuName);
            feishuPage.Controls.Add(hint);
            feishuPage.Controls.Add(feishuRef);
            feishuPage.Controls.Add(feishuImport);

            tabs.TabPages.Add(resourcePage);
            tabs.TabPages.Add(feishuPage);
            _status = new Label
            {
                Dock = DockStyle.Bottom,
                Height = 28,
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                Padding = new Padding(24, 0, 0, 0),
                Text = "正在加载我的资源…"
            };
            Controls.Add(tabs);
            Controls.Add(_status);
            Controls.Add(header);
            Shown += async (s, e) => await LoadResourcesAsync();
        }

        private async Task LoadResourcesAsync()
        {
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/resource?page=1&size=100");
                _resourceGrid.Rows.Clear();
                foreach (Dictionary<string, object> resource in JsonUtil.Rows(result, "list"))
                {
                    int idx = _resourceGrid.Rows.Add(
                        JsonUtil.Str(resource, "file_name"),
                        FormatSize(JsonUtil.Long(resource, "file_size")),
                        JsonUtil.Str(resource, "create_time"));
                    _resourceGrid.Rows[idx].Tag = resource;
                }
                _status.Text = "我的资源 " + _resourceGrid.Rows.Count + " 个";
            }
            catch (Exception ex) { _status.Text = "资源加载失败：" + ex.Message; }
        }

        private async Task ReferenceResourceAsync()
        {
            if (_resourceGrid.SelectedRows.Count == 0)
            {
                MessageBox.Show("请先选择一个资源。", "未选择资源", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            Dictionary<string, object> resource = _resourceGrid.SelectedRows[0].Tag as Dictionary<string, object>;
            if (resource == null) return;
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync("/team/" + _teamId + "/file/ref",
                    new Dictionary<string, object> { { "resource_id", JsonUtil.Int(resource, "id") } });
                MessageBox.Show(JsonUtil.Str(result, "message"), "引用成功", MessageBoxButtons.OK, MessageBoxIcon.Information);
                DialogResult = DialogResult.OK;
                Close();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "引用失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task ReferenceFeishuAsync()
        {
            string url = (_feishuUrl.Text ?? "").Trim();
            string name = (_feishuName.Text ?? "").Trim();
            if (string.IsNullOrWhiteSpace(url) || string.IsNullOrWhiteSpace(name))
            {
                MessageBox.Show("请填写飞书链接和显示名称。", "信息不完整", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync("/team/" + _teamId + "/file/feishu-ref",
                    new Dictionary<string, object>
                    {
                        { "url", url },
                        { "file_name", name },
                        { "file_type", "feishu/link" }
                    });
                MessageBox.Show(JsonUtil.Str(result, "message"), "引用成功", MessageBoxButtons.OK, MessageBoxIcon.Information);
                DialogResult = DialogResult.OK;
                Close();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "引用失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private async Task ImportFeishuAsync()
        {
            string url = (_feishuUrl.Text ?? "").Trim();
            string name = (_feishuName.Text ?? "").Trim();
            if (string.IsNullOrWhiteSpace(url) || string.IsNullOrWhiteSpace(name))
            {
                MessageBox.Show("请填写飞书链接和显示名称。", "信息不完整", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            Match match = Regex.Match(url, @"/(docx|docs?|sheet|sheets|slides|wiki|wikis|file|files|base|bitable|mindnotes|drive)/([A-Za-z0-9_-]+)",
                RegexOptions.IgnoreCase);
            if (!match.Success)
            {
                MessageBox.Show("无法从链接识别飞书资源类型，请改用“引用飞书资源”。", "链接格式不支持",
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            string type = match.Groups[1].Value.ToLowerInvariant();
            if (type == "docs" || type == "doc") type = "docx";
            if (type == "files") type = "file";
            if (type == "wikis") type = "wiki";
            if (type == "bitable") type = "base";
            if (type == "drive") type = "file";
            string token = match.Groups[2].Value;
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                    "/team/" + _teamId + "/file/feishu-import",
                    new Dictionary<string, object>
                    {
                        { "url", url },
                        { "token", token },
                        { "name", name },
                        { "file_name", name },
                        { "feishu_type", type }
                    }, 120);
                MessageBox.Show(FirstNonEmpty(JsonUtil.Str(result, "message"), "飞书资源已导入。"),
                    "导入完成", MessageBoxButtons.OK, MessageBoxIcon.Information);
                DialogResult = DialogResult.OK;
                Close();
            }
            catch (Exception ex) { MessageBox.Show(ex.Message, "导入失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
        }

        private static DataGridView Grid()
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
                RowTemplate = { Height = 42 }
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

        private static ModernButton Btn(string text, int width, bool primary)
        {
            ModernButton button = new ModernButton
            {
                Text = text,
                Size = new Size(width, 34),
                Margin = new Padding(0, 0, 8, 0),
                BackColor = primary ? Theme.Primary : Theme.Surface,
                ForeColor = primary ? Color.White : Theme.PrimaryDark,
                HoverColor = primary ? Theme.PrimaryDark : Theme.PrimarySoft,
                BorderColor = primary ? Color.Transparent : Theme.Border,
                Font = Theme.Font(8.4F, FontStyle.Bold)
            };
            button.Tag = button.BackColor;
            return button;
        }

        private static Label LabelAt(string text, int x, int y)
        {
            return new Label { Text = text, Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }

        private static string FormatSize(long bytes)
        {
            if (bytes >= 1024 * 1024) return Math.Round(bytes / 1024.0 / 1024.0, 1) + " MB";
            if (bytes >= 1024) return Math.Round(bytes / 1024.0, 1) + " KB";
            return bytes + " B";
        }

        private static string FirstNonEmpty(params string[] values)
        {
            foreach (string value in values) if (!string.IsNullOrWhiteSpace(value)) return value;
            return "";
        }
    }
}
