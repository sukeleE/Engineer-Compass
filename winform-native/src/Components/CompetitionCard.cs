using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CompetitionCard : Control
    {
        private bool _hover;

        public Dictionary<string, object> Data { get; set; }
        public string ShortName { get; set; }
        public string TypeName { get; set; }
        public int Difficulty { get; set; }
        public bool IsAiSource { get; set; }

        public CompetitionCard()
        {
            ShortName = "";
            TypeName = "";
            Width = 178;
            Height = 72;
            Margin = new Padding(0, 0, 0, 8);
            Cursor = Cursors.Hand;
            Theme.DoubleBuffer(this);
            SetStyle(
                ControlStyles.AllPaintingInWmPaint
                | ControlStyles.OptimizedDoubleBuffer
                | ControlStyles.UserPaint
                | ControlStyles.ResizeRedraw,
                true);
        }

        protected override void OnMouseEnter(EventArgs e)
        {
            base.OnMouseEnter(e);
            _hover = true;
            Invalidate();
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            base.OnMouseLeave(e);
            _hover = false;
            Invalidate();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Color outside = Parent == null ? Theme.Background : Parent.BackColor;
            e.Graphics.Clear(outside);
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle bounds = new Rectangle(0, 0, Math.Max(1, Width - 1), Math.Max(1, Height - 1));
            using (GraphicsPath path = Theme.RoundRect(bounds, 8))
            using (SolidBrush fill = new SolidBrush(_hover ? Theme.PrimarySoft : Theme.Surface))
            using (Pen border = new Pen(_hover ? Theme.Primary : Theme.Border))
            {
                e.Graphics.FillPath(fill, path);
                e.Graphics.DrawPath(border, path);
            }
            using (SolidBrush accent = new SolidBrush(Theme.Primary))
                e.Graphics.FillRectangle(accent, 0, 9, 4, Height - 18);

            Rectangle titleRect = new Rectangle(12, 7, Width - 22, 38);
            TextRenderer.DrawText(
                e.Graphics,
                ShortName,
                Theme.Font(8.8F, FontStyle.Bold),
                titleRect,
                Theme.Text,
                TextFormatFlags.Left | TextFormatFlags.Top | TextFormatFlags.WordBreak | TextFormatFlags.EndEllipsis);

            TextRenderer.DrawText(
                e.Graphics,
                TypeName,
                Theme.Font(7.7F),
                new Rectangle(12, Height - 25, Math.Max(20, Width - 88), 17),
                Theme.Muted,
                TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis);

            string stars = new string('★', Math.Max(0, Math.Min(5, Difficulty)))
                + new string('☆', Math.Max(0, 5 - Math.Max(0, Math.Min(5, Difficulty))));
            TextRenderer.DrawText(
                e.Graphics,
                stars,
                Theme.Font(7.6F, FontStyle.Bold),
                new Rectangle(Width - 76, Height - 25, 64, 17),
                Theme.Accent,
                TextFormatFlags.Right | TextFormatFlags.VerticalCenter);

            if (IsAiSource)
            {
                TextRenderer.DrawText(
                    e.Graphics,
                    "AI",
                    Theme.Font(6.9F, FontStyle.Bold),
                    new Rectangle(Width - 31, 6, 23, 16),
                    Theme.Accent,
                    TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
            }
        }
    }
}
