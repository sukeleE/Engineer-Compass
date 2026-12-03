using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class BookingImportDialog : Form
    {
        private readonly AppState _state;
        private readonly int _projectId;
        private readonly TextBox _file;
        private readonly DataGridView _grid;
        private readonly Label _status;
        private readonly ModernButton _import;
        private Dictionary<string, object> _parsed;

        public BookingImportDialog(AppState state, int projectId)
        {
            _state = state;
            _projectId = projectId;
            Text = "导入预约资源";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(900, 650);
            MinimumSize = new Size(760, 540);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;
            Panel header = new Panel { Dock = DockStyle.Top, Height = 76, Padding = new Padding(24, 14, 24, 8) };
            header.Controls.Add(new Label { Text = "导入资源台账", Font = Theme.Font(18F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 14) });
            header.Controls.Add(new Label { Text = "支持 Excel / CSV；先解析预览，确认后再写入。", Font = Theme.Font(8.8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 46) });
            Panel tools = new Panel { Dock = DockStyle.Top, Height = 58, Padding = new Padding(18, 12, 18, 8) };
            _file = new TextBox { Location = new Point(18, 12), Size = new Size(560, 32), ReadOnly = true, BorderStyle = BorderStyle.FixedSingle, BackColor = Color.White, Anchor = AnchorStyles.Left | AnchorStyles.Top | AnchorStyles.Right };
            ModernButton browse = Btn("选择文件", 82, false);
            browse.Anchor = AnchorStyles.Top | AnchorStyles.Right;
            browse.Location = new Point(586, 12);
            browse.Click += async (s, e) => await BrowseAsync();
            _import = Btn("确认导入", 88, true);
            _import.Anchor = AnchorStyles.Top | AnchorStyles.Right;
            _import.Location = new Point(676, 12);
            _import.Enabled = false;
            _import.Click += async (s, e) => await ImportAsync();
            tools.Resize += (s, e) => { _import.Left = tools.ClientSize.Width - _import.Width - 18; browse.Left = _import.Left - browse.Width - 8; _file.Width = Math.Max(200, browse.Left - 26); };
            tools.Controls.Add(_file); tools.Controls.Add(browse); tools.Controls.Add(_import);
            _grid = Grid();
            _grid.Dock = DockStyle.Fill;
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "group", HeaderText = "分组", FillWeight = 16 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "kind", HeaderText = "类型", FillWeight = 10 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "name", HeaderText = "资源名称", FillWeight = 26 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "stock", HeaderText = "库存/容量", FillWeight = 14 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "location", HeaderText = "位置", FillWeight = 16 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "issues", HeaderText = "提示", FillWeight = 30 });
            _status = new Label { Dock = DockStyle.Bottom, Height = 30, ForeColor = Theme.Subtle, Font = Theme.Font(7.8F), Padding = new Padding(24, 0, 0, 0), Text = "尚未选择文件" };
            Controls.Add(_grid); Controls.Add(_status); Controls.Add(tools); Controls.Add(header);
        }

        private async Task BrowseAsync()
        {
            using (OpenFileDialog dialog = new OpenFileDialog { Title = "选择资源表格", Filter = "表格文件|*.xlsx;*.xls;*.csv|所有文件|*.*" })
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                _file.Text = dialog.FileName;
                try
                {
                    _status.Text = "正在解析…";
                    _parsed = await _state.Api.PostFileAsync("/booking/projects/" + _projectId + "/resources/auto-parse",
                        "file", dialog.FileName, new Dictionary<string, string>(), 300);
                    RenderParsed();
                }
                catch (Exception ex) { _status.Text = "解析失败：" + ex.Message; _import.Enabled = false; }
            }
        }

        private void RenderParsed()
        {
            _grid.Rows.Clear();
            List<Dictionary<string, object>> items = JsonUtil.Rows(_parsed, "items");
            foreach (Dictionary<string, object> item in items)
            {
                bool space = JsonUtil.Str(item, "kind") == "space";
                string issues = string.Join("；", JsonUtil.Strings(item, "issues").ToArray());
                _grid.Rows.Add(
                    JsonUtil.Str(item, "group_name"),
                    space ? "空间" : "物品",
                    JsonUtil.Str(item, "name"),
                    space ? "容量 " + JsonUtil.Str(item, "capacity") : "库存 " + JsonUtil.Str(item, "quantity"),
                    JsonUtil.Str(item, "location"),
                    string.IsNullOrWhiteSpace(issues) ? "可导入" : issues);
            }
            _import.Enabled = items.Count > 0;
            _status.Text = "已解析 " + items.Count + " 项资源，请核对后确认导入。";
        }

        private async Task ImportAsync()
        {
            List<Dictionary<string, object>> items = JsonUtil.Rows(_parsed, "items");
            if (items.Count == 0) return;
            _import.Enabled = false;
            _status.Text = "正在导入…";
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync(
                    "/booking/projects/" + _projectId + "/resources/bulk",
                    new Dictionary<string, object> { { "items", items } }, 120);
                MessageBox.Show(JsonUtil.Str(result, "message"), "导入完成", MessageBoxButtons.OK, MessageBoxIcon.Information);
                DialogResult = DialogResult.OK;
                Close();
            }
            catch (Exception ex) { _status.Text = "导入失败：" + ex.Message; _import.Enabled = true; }
        }

        private static DataGridView Grid()
        {
            DataGridView g = new DataGridView { BackgroundColor = Theme.Surface, BorderStyle = BorderStyle.None, ReadOnly = true, AllowUserToAddRows = false, AllowUserToDeleteRows = false, RowHeadersVisible = false, AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill, SelectionMode = DataGridViewSelectionMode.FullRowSelect, MultiSelect = false, CellBorderStyle = DataGridViewCellBorderStyle.SingleHorizontal, ColumnHeadersBorderStyle = DataGridViewHeaderBorderStyle.None, GridColor = Theme.Border, EnableHeadersVisualStyles = false, Font = Theme.Font(8.8F), RowTemplate = { Height = 42 } };
            g.ColumnHeadersDefaultCellStyle.BackColor = Theme.Surface; g.ColumnHeadersDefaultCellStyle.ForeColor = Theme.Muted; g.ColumnHeadersDefaultCellStyle.Font = Theme.Font(8F, FontStyle.Bold); g.ColumnHeadersHeight = 36;
            g.DefaultCellStyle.BackColor = Theme.Surface; g.DefaultCellStyle.ForeColor = Theme.Text; g.DefaultCellStyle.SelectionBackColor = Theme.PrimarySoft; g.DefaultCellStyle.SelectionForeColor = Theme.PrimaryDark;
            return g;
        }

        private static ModernButton Btn(string text, int width, bool primary)
        {
            ModernButton b = new ModernButton { Text = text, Size = new Size(width, 32), BackColor = primary ? Theme.Primary : Theme.Surface, ForeColor = primary ? Color.White : Theme.PrimaryDark, HoverColor = primary ? Theme.PrimaryDark : Theme.PrimarySoft, BorderColor = primary ? Color.Transparent : Theme.Border, Font = Theme.Font(8.4F, FontStyle.Bold) };
            b.Tag = b.BackColor; return b;
        }
    }
}
