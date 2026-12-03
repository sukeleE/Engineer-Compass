using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class BookingTimelineDialog : Form
    {
        public BookingTimelineDialog(Dictionary<string, object> timeline)
        {
            Text = "资源预约周时间轴";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(1120, 700);
            MinimumSize = new Size(900, 560);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 76, Padding = new Padding(24, 14, 24, 8) };
            Label title = new Label
            {
                Text = "资源预约周时间轴",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 14)
            };
            string from = JsonUtil.Str(timeline, "from");
            int days = JsonUtil.Int(timeline, "days", 7);
            Label sub = new Label
            {
                Text = from + " 起 " + days + " 天 · 双击时间格可复制预约摘要",
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 46)
            };
            header.Controls.Add(title);
            header.Controls.Add(sub);

            DataGridView grid = Grid();
            grid.Dock = DockStyle.Fill;
            grid.Columns.Add(new DataGridViewTextBoxColumn { Name = "resource", HeaderText = "资源", FillWeight = 24 });
            DateTime start;
            if (!DateTime.TryParse(from, out start)) start = DateTime.Today;
            for (int i = 0; i < days; i++)
            {
                grid.Columns.Add(new DataGridViewTextBoxColumn
                {
                    Name = "day_" + i,
                    HeaderText = start.AddDays(i).ToString("MM-dd") + "\r\n" + DayName(start.AddDays(i)),
                    FillWeight = 18
                });
            }
            List<Dictionary<string, object>> resources = JsonUtil.Rows(timeline, "resources");
            List<Dictionary<string, object>> bookings = JsonUtil.Rows(timeline, "bookings");
            foreach (Dictionary<string, object> resource in resources)
            {
                List<string> values = new List<string> { JsonUtil.Str(resource, "name") };
                for (int i = 0; i < days; i++)
                {
                    DateTime day = start.AddDays(i);
                    string dayText = day.ToString("yyyy-MM-dd");
                    List<Dictionary<string, object>> rows = bookings.Where(b =>
                        JsonUtil.Int(b, "resource_id") == JsonUtil.Int(resource, "id")
                        && string.Compare(JsonUtil.Str(b, "start_time"), dayText + " 23:59", StringComparison.Ordinal) <= 0
                        && string.Compare(JsonUtil.Str(b, "end_time"), dayText, StringComparison.Ordinal) >= 0).ToList();
                    if (rows.Count == 0)
                    {
                        values.Add("-");
                    }
                    else
                    {
                        List<string> lines = new List<string>();
                        foreach (Dictionary<string, object> b in rows.Take(3))
                            lines.Add(TimePart(JsonUtil.Str(b, "start_time")) + "-" + TimePart(JsonUtil.Str(b, "end_time"))
                                + "  " + JsonUtil.Str(b, "booker_name")
                                + "  " + BookingStatus(JsonUtil.Str(b, "status")));
                        if (rows.Count > 3) lines.Add("+" + (rows.Count - 3) + " 条");
                        values.Add(string.Join("\r\n", lines.ToArray()));
                    }
                }
                int idx = grid.Rows.Add(values.ToArray());
                grid.Rows[idx].Tag = resource;
            }
            grid.CellDoubleClick += (s, e) =>
            {
                if (e.RowIndex < 0 || e.ColumnIndex < 1) return;
                string text = Convert.ToString(grid.Rows[e.RowIndex].Cells[e.ColumnIndex].Value);
                if (string.IsNullOrWhiteSpace(text) || text == "-") return;
                try { Clipboard.SetText(text); } catch { }
            };
            Controls.Add(grid);
            Controls.Add(header);
        }

        private static string DayName(DateTime date)
        {
            string[] names = { "周日", "周一", "周二", "周三", "周四", "周五", "周六" };
            return names[(int)date.DayOfWeek];
        }

        private static string TimePart(string value)
        {
            return value != null && value.Length >= 16 ? value.Substring(11, 5) : value;
        }

        private static string BookingStatus(string status)
        {
            if (status == "confirmed") return "已确认";
            if (status == "pending") return "待审批";
            return status;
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
                SelectionMode = DataGridViewSelectionMode.CellSelect,
                MultiSelect = false,
                CellBorderStyle = DataGridViewCellBorderStyle.Single,
                ColumnHeadersBorderStyle = DataGridViewHeaderBorderStyle.None,
                GridColor = Theme.Border,
                EnableHeadersVisualStyles = false,
                Font = Theme.Font(8.2F),
                RowTemplate = { Height = 62 }
            };
            grid.ColumnHeadersDefaultCellStyle.BackColor = Theme.Surface;
            grid.ColumnHeadersDefaultCellStyle.ForeColor = Theme.Muted;
            grid.ColumnHeadersDefaultCellStyle.Font = Theme.Font(7.8F, FontStyle.Bold);
            grid.ColumnHeadersHeight = 46;
            grid.DefaultCellStyle.BackColor = Theme.Surface;
            grid.DefaultCellStyle.ForeColor = Theme.Text;
            grid.DefaultCellStyle.SelectionBackColor = Theme.PrimarySoft;
            grid.DefaultCellStyle.SelectionForeColor = Theme.PrimaryDark;
            grid.DefaultCellStyle.WrapMode = DataGridViewTriState.True;
            return grid;
        }
    }
}
