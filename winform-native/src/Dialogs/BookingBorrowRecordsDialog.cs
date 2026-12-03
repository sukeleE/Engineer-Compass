using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class BookingBorrowRecordsDialog : Form
    {
        private readonly AppState _state;
        private readonly TextBox _query;
        private readonly ComboBox _kind;
        private readonly ComboBox _status;
        private readonly DataGridView _grid;
        private readonly Label _statusLabel;

        public BookingBorrowRecordsDialog(AppState state)
        {
            _state = state;
            Text = "借用记录";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(1000, 650);
            MinimumSize = new Size(820, 540);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 76, Padding = new Padding(24, 14, 24, 8) };
            Label title = new Label { Text = "设备 / 教室借用记录", Font = Theme.Font(18F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(24, 14) };
            Label sub = new Label { Text = "跨项目查询临时借用与归还记录，并导出 Excel。", Font = Theme.Font(8.8F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(26, 46) };
            header.Controls.Add(title);
            header.Controls.Add(sub);

            Panel tools = new Panel { Dock = DockStyle.Top, Height = 54, Padding = new Padding(16, 10, 16, 8) };
            _query = new PlaceholderBox
            {
                PlaceholderText = "物品 / 教室 / 姓名 / 学号 / 项目",
                Location = new Point(16, 10),
                Size = new Size(300, 32),
                Font = Theme.Font(9F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White
            };
            _kind = Combo(326, 10, 110);
            _kind.Items.AddRange(new object[] { "全部类型", "设备", "教室" });
            _kind.SelectedIndex = 0;
            _status = Combo(444, 10, 120);
            _status.Items.AddRange(new object[] { "全部状态", "使用中", "使用完成", "已取消" });
            _status.SelectedIndex = 0;
            ModernButton search = Btn("查询", 68, true);
            search.Location = new Point(574, 10);
            search.Click += async (s, e) => await LoadAsync();
            ModernButton export = Btn("导出 Excel", 88, false);
            export.Location = new Point(650, 10);
            export.Click += async (s, e) => await ExportAsync();
            tools.Controls.Add(_query);
            tools.Controls.Add(_kind);
            tools.Controls.Add(_status);
            tools.Controls.Add(search);
            tools.Controls.Add(export);

            _grid = Grid();
            _grid.Dock = DockStyle.Fill;
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "time", HeaderText = "登记时间", FillWeight = 20 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "project", HeaderText = "项目", FillWeight = 22 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "kind", HeaderText = "类型", FillWeight = 10 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "item", HeaderText = "物品 / 教室", FillWeight = 24 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "booker", HeaderText = "借用人与学号", FillWeight = 22 });
            _grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "status", HeaderText = "状态", FillWeight = 12 });
            _statusLabel = new Label
            {
                Dock = DockStyle.Bottom,
                Height = 28,
                ForeColor = Theme.Subtle,
                Font = Theme.Font(7.8F),
                Padding = new Padding(24, 0, 0, 0),
                Text = "正在加载…"
            };
            Controls.Add(_grid);
            Controls.Add(_statusLabel);
            Controls.Add(tools);
            Controls.Add(header);
            Shown += async (s, e) => await LoadAsync();
        }

        private async Task LoadAsync()
        {
            try
            {
                string path = "/booking/borrow-records?" + QueryString();
                Dictionary<string, object> result = await _state.Api.GetObjectAsync(path);
                _grid.Rows.Clear();
                foreach (Dictionary<string, object> row in JsonUtil.Rows(result, "records"))
                {
                    string kind = JsonUtil.Str(row, "kind") == "room" ? "教室" : "设备";
                    int idx = _grid.Rows.Add(
                        JsonUtil.Str(row, "start_time"),
                        JsonUtil.Str(row, "project_name"),
                        kind,
                        JsonUtil.Str(row, "item_name"),
                        JsonUtil.Str(row, "booker_name") + "  " + JsonUtil.Str(row, "booker_student_no"),
                        RecordStatus(JsonUtil.Str(row, "status")));
                    _grid.Rows[idx].Tag = row;
                }
                Dictionary<string, object> stats = JsonUtil.Dict(result, "stats");
                _statusLabel.Text = "共 " + JsonUtil.Int(result, "matched") + " 条 · 设备 "
                    + JsonUtil.Int(stats, "device") + " · 教室 " + JsonUtil.Int(stats, "room")
                    + " · 今日 " + JsonUtil.Int(stats, "today") + " · 使用人 " + JsonUtil.Int(stats, "people");
            }
            catch (Exception ex) { _statusLabel.Text = "加载失败：" + ex.Message; }
        }

        private async Task ExportAsync()
        {
            using (SaveFileDialog dialog = new SaveFileDialog
            {
                Title = "导出借用记录",
                Filter = "Excel 文件|*.xlsx",
                FileName = "借用记录-" + DateTime.Today.ToString("yyyyMMdd") + ".xlsx"
            })
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                try
                {
                    byte[] bytes = await _state.Api.GetBytesAsync("/booking/borrow-records/export?" + QueryString(), 120);
                    File.WriteAllBytes(dialog.FileName, bytes);
                    _statusLabel.Text = "已导出：" + Path.GetFileName(dialog.FileName);
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "导出失败", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        private string QueryString()
        {
            string q = (_query.Text ?? "").Trim();
            string kind = _kind.SelectedIndex == 1 ? "device" : (_kind.SelectedIndex == 2 ? "room" : "");
            string status = _status.SelectedIndex == 1 ? "confirmed" : (_status.SelectedIndex == 2 ? "completed" : (_status.SelectedIndex == 3 ? "canceled" : ""));
            List<string> parts = new List<string>();
            if (!string.IsNullOrWhiteSpace(q)) parts.Add("q=" + Uri.EscapeDataString(q));
            if (!string.IsNullOrWhiteSpace(kind)) parts.Add("kind=" + kind);
            if (!string.IsNullOrWhiteSpace(status)) parts.Add("status=" + status);
            return string.Join("&", parts.ToArray());
        }

        private static string RecordStatus(string status)
        {
            if (status == "confirmed") return "使用中";
            if (status == "completed") return "使用完成";
            if (status == "pending") return "待审批";
            if (status == "rejected") return "已驳回";
            return "已取消";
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

        private static ComboBox Combo(int x, int y, int width)
        {
            return new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Location = new Point(x, y), Size = new Size(width, 32), Font = Theme.Font(9F) };
        }

        private static ModernButton Btn(string text, int width, bool primary)
        {
            ModernButton button = new ModernButton
            {
                Text = text,
                Size = new Size(width, 32),
                BackColor = primary ? Theme.Primary : Theme.Surface,
                ForeColor = primary ? Color.White : Theme.PrimaryDark,
                HoverColor = primary ? Theme.PrimaryDark : Theme.PrimarySoft,
                BorderColor = primary ? Color.Transparent : Theme.Border,
                Font = Theme.Font(8.4F, FontStyle.Bold)
            };
            button.Tag = button.BackColor;
            return button;
        }
    }
}
