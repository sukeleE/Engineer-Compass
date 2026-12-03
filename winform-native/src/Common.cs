using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using ReaLTaiizor.Colors;
using ReaLTaiizor.Manager;
using ReaLTaiizor.Util;
using MaterialCard = ReaLTaiizor.Controls.MaterialCard;

namespace EngineerCompass.Native
{
    public static class Theme
    {
        public static readonly Color Background = Color.FromArgb(248, 250, 252);
        public static readonly Color Surface = Color.White;
        public static readonly Color Sidebar = Color.FromArgb(15, 42, 46);
        public static readonly Color SidebarHover = Color.FromArgb(27, 58, 63);
        public static readonly Color Primary = Color.FromArgb(15, 118, 110);
        public static readonly Color PrimaryDark = Color.FromArgb(12, 94, 88);
        public static readonly Color PrimarySoft = Color.FromArgb(231, 245, 242);
        public static readonly Color Accent = Color.FromArgb(217, 119, 6);
        public static readonly Color AccentSoft = Color.FromArgb(254, 243, 199);
        public static readonly Color Danger = Color.FromArgb(190, 18, 60);
        public static readonly Color DangerSoft = Color.FromArgb(255, 228, 236);
        public static readonly Color Text = Color.FromArgb(23, 32, 51);
        public static readonly Color Muted = Color.FromArgb(102, 112, 133);
        public static readonly Color Subtle = Color.FromArgb(148, 163, 184);
        public static readonly Color Border = Color.FromArgb(228, 231, 236);
        public static readonly Color RowHover = Color.FromArgb(248, 250, 252);

        public static Font Font(float size, FontStyle style = FontStyle.Regular)
        {
            float adjusted = size;
            if (size <= 8.5F) adjusted = size + 0.7F;
            else if (size <= 10F) adjusted = size + 0.45F;
            else if (size < 14F) adjusted = size + 0.2F;
            return new Font("Microsoft YaHei UI", adjusted, style, GraphicsUnit.Point);
        }

        public static void DoubleBuffer(Control control)
        {
            if (control == null) return;
            System.Reflection.PropertyInfo property = typeof(Control).GetProperty("DoubleBuffered", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic);
            if (property != null) property.SetValue(control, true, null);
        }

        public static void FadeIn(Form form)
        {
            if (form == null || form.IsDisposed) return;
            try
            {
                form.Opacity = 0;
                Timer timer = new Timer { Interval = 16 };
                timer.Tick += (s, e) => {
                    if (form.IsDisposed || form.Opacity >= 1)
                    {
                        timer.Stop();
                        timer.Dispose();
                        if (!form.IsDisposed) form.Opacity = 1;
                        return;
                    }
                    form.Opacity = Math.Min(1, form.Opacity + 0.09);
                };
                timer.Start();
            }
            catch { }
        }

        public static GraphicsPath RoundRect(Rectangle bounds, int radius)
        {
            int d = Math.Max(1, radius * 2);
            GraphicsPath path = new GraphicsPath();
            path.AddArc(bounds.Left, bounds.Top, d, d, 180, 90);
            path.AddArc(bounds.Right - d, bounds.Top, d, d, 270, 90);
            path.AddArc(bounds.Right - d, bounds.Bottom - d, d, d, 0, 90);
            path.AddArc(bounds.Left, bounds.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }
    }

    public static class MaterialTheme
    {
        public static void Apply()
        {
            try
            {
                MaterialSkinManager manager = MaterialSkinManager.Instance;
                manager.Theme = MaterialSkinManager.Themes.LIGHT;
                manager.ColorScheme = new MaterialColorScheme(
                    Theme.Primary,
                    Theme.PrimaryDark,
                    Theme.PrimarySoft,
                    Theme.Accent,
                    MaterialTextShade.DARK);
            }
            catch { }
        }
    }

    public static class JsonUtil
    {
        private static readonly JavaScriptSerializer Serializer = new JavaScriptSerializer();

        public static string Serialize(object value)
        {
            return Serializer.Serialize(value);
        }

        public static string ParseString(string json)
        {
            if (string.IsNullOrWhiteSpace(json) || json == "null") return "";
            try { return Serializer.Deserialize<string>(json) ?? ""; }
            catch { return ""; }
        }

        public static Dictionary<string, object> ParseObject(string json)
        {
            if (string.IsNullOrWhiteSpace(json)) return new Dictionary<string, object>();
            Dictionary<string, object> row = Serializer.DeserializeObject(json) as Dictionary<string, object>;
            return row ?? new Dictionary<string, object>();
        }

        public static List<Dictionary<string, object>> ParseRows(string json)
        {
            var rows = new List<Dictionary<string, object>>();
            object value = Serializer.DeserializeObject(string.IsNullOrWhiteSpace(json) ? "[]" : json);
            object[] arr = value as object[];
            if (arr != null)
            {
                foreach (object item in arr)
                {
                    Dictionary<string, object> row = item as Dictionary<string, object>;
                    if (row != null) rows.Add(row);
                }
            }
            return rows;
        }

        public static object Get(Dictionary<string, object> row, string key)
        {
            if (row == null || key == null || !row.ContainsKey(key)) return null;
            return row[key];
        }

        public static string Str(Dictionary<string, object> row, string key)
        {
            object value = Get(row, key);
            return value == null ? "" : Convert.ToString(value, CultureInfo.InvariantCulture);
        }

        public static int Int(Dictionary<string, object> row, string key, int fallback = 0)
        {
            object value = Get(row, key);
            if (value == null) return fallback;
            int n;
            return int.TryParse(Convert.ToString(value, CultureInfo.InvariantCulture), out n) ? n : fallback;
        }

        public static long Long(Dictionary<string, object> row, string key, long fallback = 0)
        {
            object value = Get(row, key);
            if (value == null) return fallback;
            long n;
            return long.TryParse(Convert.ToString(value, CultureInfo.InvariantCulture), out n) ? n : fallback;
        }

        public static bool Bool(Dictionary<string, object> row, string key)
        {
            object value = Get(row, key);
            if (value == null) return false;
            bool b;
            if (bool.TryParse(Convert.ToString(value, CultureInfo.InvariantCulture), out b)) return b;
            int n;
            return int.TryParse(Convert.ToString(value, CultureInfo.InvariantCulture), out n) && n != 0;
        }

        public static Dictionary<string, object> Dict(Dictionary<string, object> row, string key)
        {
            return Get(row, key) as Dictionary<string, object> ?? new Dictionary<string, object>();
        }

        public static List<Dictionary<string, object>> Rows(Dictionary<string, object> row, string key)
        {
            var result = new List<Dictionary<string, object>>();
            object[] arr = Get(row, key) as object[];
            if (arr != null)
            {
                foreach (object item in arr)
                {
                    Dictionary<string, object> d = item as Dictionary<string, object>;
                    if (d != null) result.Add(d);
                }
            }
            return result;
        }

        public static List<string> Strings(Dictionary<string, object> row, string key)
        {
            var result = new List<string>();
            object[] arr = Get(row, key) as object[];
            if (arr != null)
            {
                foreach (object item in arr) if (item != null) result.Add(Convert.ToString(item));
            }
            return result;
        }

        public static List<int> Ints(Dictionary<string, object> row, string key)
        {
            var result = new List<int>();
            object[] arr = Get(row, key) as object[];
            if (arr != null)
            {
                foreach (object item in arr)
                {
                    int value;
                    if (item != null && int.TryParse(Convert.ToString(item, CultureInfo.InvariantCulture), out value))
                        result.Add(value);
                }
            }
            return result;
        }
    }

    public static class HtmlText
    {
        public static string FromRichTextBox(RichTextBox box)
        {
            if (box == null || string.IsNullOrEmpty(box.Text)) return "";
            StringBuilder html = new StringBuilder("<p>");
            string openTags = "";
            for (int i = 0; i < box.TextLength; i++)
            {
                char ch = box.Text[i];
                if (ch == '\r') continue;
                if (ch == '\n')
                {
                    if (openTags.Length > 0)
                    {
                        html.Append("</u></i></b>");
                        openTags = "";
                    }
                    html.Append("<br>");
                    continue;
                }
                box.Select(i, 1);
                Font font = box.SelectionFont;
                StringBuilder tags = new StringBuilder();
                if (font != null)
                {
                    if (font.Bold) tags.Append("<b>");
                    if (font.Italic) tags.Append("<i>");
                    if (font.Underline) tags.Append("<u>");
                }
                string current = tags.ToString();
                if (current != openTags)
                {
                    if (openTags.Length > 0) html.Append("</u></i></b>");
                    html.Append(current);
                    openTags = current;
                }
                html.Append(WebUtility.HtmlEncode(ch.ToString()));
            }
            if (openTags.Length > 0) html.Append("</u></i></b>");
            html.Append("</p>");
            return html.ToString();
        }

        public static string ToPlainText(string html)
        {
            if (string.IsNullOrWhiteSpace(html)) return "";
            string text = Regex.Replace(html, @"<br\s*/?>", "\n", RegexOptions.IgnoreCase);
            text = Regex.Replace(text, @"</p\s*>", "\n", RegexOptions.IgnoreCase);
            text = Regex.Replace(text, @"<[^>]+>", "");
            return WebUtility.HtmlDecode(text).Trim();
        }
    }

    public class RoundedPanel : Panel
    {
        public int Radius { get; set; }
        public Color BorderColor { get; set; }
        public int BorderWidth { get; set; }

        public RoundedPanel()
        {
            Radius = 10;
            BorderColor = Theme.Border;
            BorderWidth = 1;
            BackColor = Theme.Surface;
            Theme.DoubleBuffer(this);
            SetStyle(
                ControlStyles.AllPaintingInWmPaint
                | ControlStyles.OptimizedDoubleBuffer
                | ControlStyles.UserPaint
                | ControlStyles.ResizeRedraw,
                true);
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            // The rounded body is painted in OnPaint after clearing the control surface.
        }

        protected override void OnResize(EventArgs eventargs)
        {
            base.OnResize(eventargs);
            Invalidate();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Color outside = Parent == null || Parent.BackColor == Color.Transparent
                ? Theme.Background
                : Parent.BackColor;
            e.Graphics.Clear(outside);
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle rect = new Rectangle(0, 0, Math.Max(1, Width - 1), Math.Max(1, Height - 1));
            using (GraphicsPath path = Theme.RoundRect(rect, Radius))
            using (SolidBrush fill = new SolidBrush(BackColor))
            using (Pen pen = new Pen(BorderColor, BorderWidth))
            {
                e.Graphics.FillPath(fill, path);
                if (BorderWidth > 0) e.Graphics.DrawPath(pen, path);
            }
            base.OnPaint(e);
        }
    }

    public class MonthlyBarChart : Control
    {
        private readonly int[] _values = new int[12];

        public MonthlyBarChart()
        {
            Theme.DoubleBuffer(this);
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint, true);
        }

        public void SetValues(int[] values)
        {
            for (int i = 0; i < 12; i++) _values[i] = values != null && i < values.Length ? Math.Max(0, values[i]) : 0;
            Invalidate();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            e.Graphics.Clear(BackColor);
            int left = 10;
            int right = 8;
            int top = 14;
            int bottom = 24;
            int height = Math.Max(20, Height - top - bottom);
            int width = Math.Max(40, Width - left - right);
            int max = Math.Max(1, _values.Length == 0 ? 1 : _values.Max());
            using (Pen gridPen = new Pen(Color.FromArgb(236, 240, 244))) {
                for (int i = 0; i <= 3; i++) {
                    int y = top + (int)(height * (i / 3f));
                    e.Graphics.DrawLine(gridPen, left, y, left + width, y);
                }
            }
            float slot = width / 12f;
            using (Font monthFont = Theme.Font(7F))
            using (Font valueFont = Theme.Font(7F, FontStyle.Bold))
            using (SolidBrush muted = new SolidBrush(Theme.Muted))
            using (SolidBrush textBrush = new SolidBrush(Theme.Text))
            using (SolidBrush normal = new SolidBrush(Color.FromArgb(40, 142, 132)))
            using (SolidBrush current = new SolidBrush(Theme.Accent)) {
                int currentMonth = DateTime.Now.Month;
                for (int i = 0; i < 12; i++) {
                    int barH = (int)(height * (_values[i] / (float)max));
                    int barW = Math.Max(8, (int)(slot * .52f));
                    int x = left + (int)(slot * i + (slot - barW) / 2f);
                    int y = top + height - barH;
                    Rectangle bar = new Rectangle(x, y, barW, Math.Max(2, barH));
                    using (GraphicsPath path = Theme.RoundRect(bar, 3)) {
                        e.Graphics.FillPath(i + 1 == currentMonth ? current : normal, path);
                    }
                    string label = (i + 1).ToString();
                    SizeF size = e.Graphics.MeasureString(label, monthFont);
                    e.Graphics.DrawString(label, monthFont, muted, left + slot * i + (slot - size.Width) / 2f, top + height + 5);
                    if (_values[i] > 0) {
                        string val = _values[i].ToString();
                        SizeF vs = e.Graphics.MeasureString(val, valueFont);
                        e.Graphics.DrawString(val, valueFont, textBrush, x + (barW - vs.Width) / 2f, Math.Max(0, y - 12));
                    }
                }
            }
        }
    }

    public class ActivityBar : Control
    {
        private readonly Timer _timer;
        private int _offset;
        private bool _running;

        public ActivityBar()
        {
            Height = 3;
            Theme.DoubleBuffer(this);
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint, true);
            _timer = new Timer { Interval = 16 };
            _timer.Tick += (s, e) => {
                _offset = (_offset + 9) % Math.Max(1, Width + 100);
                Invalidate();
            };
        }

        public bool Running
        {
            get { return _running; }
            set
            {
                _running = value;
                if (value) _timer.Start();
                else _timer.Stop();
                Invalidate();
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            e.Graphics.Clear(BackColor);
            if (!_running) return;
            int segment = Math.Max(80, Width / 5);
            int x = _offset - 100;
            using (GraphicsPath path = Theme.RoundRect(new Rectangle(x, 0, segment, Height), Height / 2))
            using (SolidBrush brush = new SolidBrush(Theme.Primary))
                e.Graphics.FillPath(brush, path);
        }
    }

    public class ModernButton : Button
    {
        public int Radius { get; set; }
        public Color HoverColor { get; set; }
        public Color BorderColor { get; set; }

        public ModernButton()
        {
            Radius = 7;
            Height = 36;
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            Cursor = Cursors.Hand;
            Font = Theme.Font(9F, FontStyle.Bold);
            ForeColor = Color.White;
            BackColor = Theme.Primary;
            HoverColor = Theme.PrimaryDark;
            BorderColor = Color.Transparent;
            Theme.DoubleBuffer(this);
            SetStyle(ControlStyles.ResizeRedraw, true);
        }

        protected override void OnMouseEnter(EventArgs e)
        {
            base.OnMouseEnter(e);
            if (Enabled) BackColor = HoverColor;
            Invalidate();
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            base.OnMouseLeave(e);
            if (Enabled) BackColor = Tag as Color? ?? Theme.Primary;
            Invalidate();
        }

        protected override void OnPaint(PaintEventArgs pevent)
        {
            Color outside = Parent == null || Parent.BackColor == Color.Transparent
                ? Theme.Background
                : Parent.BackColor;
            pevent.Graphics.Clear(outside);
            pevent.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle rect = new Rectangle(0, 0, Width - 1, Height - 1);
            using (GraphicsPath path = Theme.RoundRect(rect, Radius))
            using (SolidBrush fill = new SolidBrush(Enabled ? BackColor : Color.FromArgb(203, 213, 225)))
            using (Pen pen = new Pen(BorderColor, 1))
            {
                pevent.Graphics.FillPath(fill, path);
                if (BorderColor != Color.Transparent) pevent.Graphics.DrawPath(pen, path);
            }
            TextRenderer.DrawText(pevent.Graphics, Text, Font, rect, Enabled ? ForeColor : Color.White,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis);
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            Invalidate();
        }
    }

    public class NavItem : Button
    {
        public bool Selected { get; set; }
        public string IconText { get; set; }
        public string Key { get; set; }

        public NavItem()
        {
            Height = 46;
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            TextAlign = ContentAlignment.MiddleLeft;
            Padding = new Padding(17, 0, 0, 0);
            Font = Theme.Font(9F);
            ForeColor = Theme.Muted;
            BackColor = Theme.Surface;
            Cursor = Cursors.Hand;
            Theme.DoubleBuffer(this);
        }

        protected override void OnPaint(PaintEventArgs pevent)
        {
            Color bg = Selected ? Theme.PrimarySoft : (ClientRectangle.Contains(PointToClient(Cursor.Position)) ? Theme.RowHover : Theme.Surface);
            using (SolidBrush brush = new SolidBrush(bg)) pevent.Graphics.FillRectangle(brush, ClientRectangle);
            if (Selected)
            {
                using (SolidBrush accent = new SolidBrush(Theme.Primary))
                    pevent.Graphics.FillRectangle(accent, 0, 7, 3, Height - 14);
            }
            Rectangle iconRect = new Rectangle(16, 0, 24, Height);
            using (Font iconFont = new Font("Segoe MDL2 Assets", 12F, FontStyle.Regular))
                TextRenderer.DrawText(pevent.Graphics, IconText, iconFont, iconRect,
                    Selected ? Theme.Primary : Theme.Subtle, TextFormatFlags.VerticalCenter | TextFormatFlags.HorizontalCenter);
            Rectangle textRect = new Rectangle(50, 0, Width - 62, Height);
            TextRenderer.DrawText(pevent.Graphics, Text, Font, textRect, Selected ? Theme.PrimaryDark : ForeColor,
                TextFormatFlags.VerticalCenter | TextFormatFlags.Left | TextFormatFlags.EndEllipsis);
        }

        protected override void OnMouseEnter(EventArgs e)
        {
            base.OnMouseEnter(e);
            Invalidate();
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            base.OnMouseLeave(e);
            Invalidate();
        }
    }

    public class StatCard : MaterialCard
    {
        private readonly Label _title;
        private readonly Label _value;
        private readonly Label _detail;
        private readonly Panel _stripe;

        public StatCard(string title, string value, string detail, Color accent)
        {
            Height = 104;
            Padding = new Padding(18, 15, 16, 12);
            Margin = new Padding(0, 0, 12, 0);
            BackColor = Theme.Surface;
            Depth = 1;
            _stripe = new Panel { BackColor = accent, Width = 4, Dock = DockStyle.Left };
            _title = new Label { Text = title, ForeColor = Theme.Muted, Font = Theme.Font(8.8F), AutoSize = true, Location = new Point(18, 13) };
            _value = new Label { Text = value, ForeColor = Theme.Text, Font = Theme.Font(21F, FontStyle.Bold), AutoSize = true, Location = new Point(16, 34) };
            _detail = new Label { Text = detail, ForeColor = Theme.Subtle, Font = Theme.Font(8.2F), AutoSize = true, Location = new Point(18, 74) };
            Controls.Add(_detail);
            Controls.Add(_value);
            Controls.Add(_title);
            Controls.Add(_stripe);
        }

        public void SetValue(string value, string detail)
        {
            _value.Text = value;
            _detail.Text = detail;
        }
    }

    public class AvatarCircle : Control
    {
        public string Initial { get; set; }
        public Color FillColor { get; set; }

        public AvatarCircle()
        {
            Initial = "客";
            FillColor = Theme.Primary;
            Size = new Size(34, 34);
            Theme.DoubleBuffer(this);
            SetStyle(ControlStyles.ResizeRedraw, true);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Color outside = Parent == null || Parent.BackColor == Color.Transparent
                ? Theme.Background
                : Parent.BackColor;
            e.Graphics.Clear(outside);
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using (SolidBrush brush = new SolidBrush(FillColor))
                e.Graphics.FillEllipse(brush, 0, 0, Width - 1, Height - 1);
            TextRenderer.DrawText(e.Graphics, Initial, Theme.Font(10F, FontStyle.Bold), ClientRectangle, Color.White,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            Invalidate();
        }
    }

    public class PlaceholderBox : TextBox
    {
        private const int EM_SETCUEBANNER = 0x1501;

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr SendMessage(IntPtr hWnd, int msg, IntPtr wParam, string lParam);

        public string PlaceholderText { get; set; }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            if (!string.IsNullOrEmpty(PlaceholderText))
            {
                SendMessage(Handle, EM_SETCUEBANNER, (IntPtr)1, PlaceholderText);
            }
        }
    }

    public interface IAppPage
    {
        Task LoadAsync();
    }

    public static class UiText
    {
        public static string Month(int value)
        {
            return value > 0 && value <= 12 ? value + " 月" : "待定";
        }

        public static string Difficulty(int value)
        {
            if (value <= 0) return "未评估";
            return new string('★', Math.Min(5, value)) + new string('☆', Math.Max(0, 5 - value));
        }

        public static string Short(string text, int max)
        {
            if (string.IsNullOrEmpty(text)) return "";
            string clean = text.Replace("\r", " ").Replace("\n", " ").Trim();
            return clean.Length <= max ? clean : clean.Substring(0, Math.Max(0, max - 1)) + "…";
        }
    }
}
