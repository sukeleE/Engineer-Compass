using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class SubmitReportDialog : Form
    {
        private readonly ComboBox _target;
        private readonly RichTextBox _body;
        private readonly NumericUpDown _progress;
        private readonly NumericUpDown _rating;
        private readonly Label _progressLabel;
        private readonly Label _ratingLabel;
        private readonly ListBox _attachments;
        private readonly List<AttachmentItem> _files = new List<AttachmentItem>();
        private readonly List<Dictionary<string, object>> _dues;

        public Dictionary<string, object> SelectedDue
        {
            get
            {
                TargetItem item = _target.SelectedItem as TargetItem;
                return item == null ? null : item.Due;
            }
        }
        public bool FreeReport { get { return SelectedDue == null; } }
        public string Html { get { return HtmlText.FromRichTextBox(_body); } }
        public int SelfProgress { get { return (int)_progress.Value; } }
        public int SelfRating { get { return (int)_rating.Value; } }

        public SubmitReportDialog(List<Dictionary<string, object>> dues)
        {
            _dues = dues ?? new List<Dictionary<string, object>>();
            Text = "写汇报";
            StartPosition = FormStartPosition.CenterParent;
            ClientSize = new Size(840, 700);
            MinimumSize = new Size(720, 600);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;

            Panel header = new Panel { Dock = DockStyle.Top, Height = 92, Padding = new Padding(24, 14, 24, 8) };
            Label title = new Label
            {
                Text = "写进度汇报",
                Font = Theme.Font(18F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 14)
            };
            Label sub = new Label
            {
                Text = "周期任务会同步到打卡看板；也可以写一条不关联周期的自由汇报。",
                Font = Theme.Font(8.8F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 46)
            };
            _target = new ComboBox
            {
                DropDownStyle = ComboBoxStyle.DropDownList,
                Location = new Point(24, 65),
                Size = new Size(560, 28),
                Font = Theme.Font(9F)
            };
            TargetItem free = new TargetItem("自由汇报 · 不关联周期任务", null);
            _target.Items.Add(free);
            foreach (Dictionary<string, object> due in _dues)
            {
                Dictionary<string, object> schedule = JsonUtil.Dict(due, "schedule");
                string titleText = JsonUtil.Str(schedule, "title");
                string period = JsonUtil.Str(due, "period_key");
                string dueAt = JsonUtil.Str(due, "due_at");
                _target.Items.Add(new TargetItem(titleText + " · " + period + " · 截止 " + dueAt, due));
            }
            _target.SelectedIndex = _target.Items.Count > 1 ? 1 : 0;
            _target.SelectedIndexChanged += (s, e) => RefreshTargetFields();
            header.Controls.Add(title);
            header.Controls.Add(sub);
            header.Controls.Add(_target);

            Panel formatBar = new Panel { Dock = DockStyle.Top, Height = 46, Padding = new Padding(22, 6, 22, 6) };
            ModernButton bold = FormatButton("B", 38, FontStyle.Bold);
            bold.Click += (s, e) => ToggleSelectionStyle(FontStyle.Bold);
            ModernButton italic = FormatButton("I", 38, FontStyle.Italic);
            italic.Click += (s, e) => ToggleSelectionStyle(FontStyle.Italic);
            ModernButton underline = FormatButton("U", 38, FontStyle.Underline);
            underline.Click += (s, e) => ToggleSelectionStyle(FontStyle.Underline);
            ModernButton normal = FormatButton("正文", 58, FontStyle.Regular);
            normal.Click += (s, e) => SetSelectionFont(Theme.Font(9.6F));
            ModernButton attach = new ModernButton
            {
                Text = "添加附件",
                Size = new Size(96, 32),
                Location = new Point(0, 0),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            attach.Tag = attach.BackColor;
            attach.Click += (s, e) => AddAttachment();
            formatBar.Controls.Add(bold);
            formatBar.Controls.Add(italic);
            formatBar.Controls.Add(underline);
            formatBar.Controls.Add(normal);
            formatBar.Controls.Add(attach);
            formatBar.Resize += (s, e) => attach.Left = formatBar.ClientSize.Width - attach.Width - 22;

            Panel bodyHost = new Panel { Dock = DockStyle.Fill, Padding = new Padding(22, 0, 22, 0) };
            _body = new RichTextBox
            {
                Dock = DockStyle.Fill,
                Font = Theme.Font(9.8F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White,
                ForeColor = Theme.Text,
                DetectUrls = false,
                AcceptsTab = true
            };
            bodyHost.Controls.Add(_body);

            Panel side = new Panel { Dock = DockStyle.Right, Width = 270, Padding = new Padding(0, 0, 22, 0) };
            Label selfTitle = new Label
            {
                Text = "自评与附件",
                Font = Theme.Font(10F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(0, 8)
            };
            _progressLabel = SideLabel("自评进度（0-100）", 42);
            _progress = new NumericUpDown
            {
                Location = new Point(0, 65),
                Size = new Size(220, 32),
                Minimum = 0,
                Maximum = 100,
                Value = 0,
                Font = Theme.Font(9F),
                Visible = false
            };
            _ratingLabel = SideLabel("自评星级（1-5）", 108);
            _rating = new NumericUpDown
            {
                Location = new Point(0, 131),
                Size = new Size(220, 32),
                Minimum = 1,
                Maximum = 5,
                Value = 3,
                Font = Theme.Font(9F),
                Visible = false
            };
            Label attLabel = SideLabel("附件（单个 ≤20MB）", 176);
            _attachments = new ListBox
            {
                Location = new Point(0, 199),
                Size = new Size(220, 260),
                Anchor = AnchorStyles.Top | AnchorStyles.Left | AnchorStyles.Right | AnchorStyles.Bottom,
                Font = Theme.Font(8.8F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.White
            };
            ModernButton remove = new ModernButton
            {
                Text = "移除附件",
                Size = new Size(88, 32),
                Anchor = AnchorStyles.Bottom | AnchorStyles.Left,
                BackColor = Theme.Surface,
                ForeColor = Theme.Danger,
                HoverColor = Theme.DangerSoft,
                BorderColor = Theme.Border
            };
            remove.Tag = remove.BackColor;
            remove.Click += (s, e) => RemoveAttachment();
            side.Controls.Add(selfTitle);
            side.Controls.Add(_progressLabel);
            side.Controls.Add(_progress);
            side.Controls.Add(_ratingLabel);
            side.Controls.Add(_rating);
            side.Controls.Add(attLabel);
            side.Controls.Add(_attachments);
            side.Controls.Add(remove);
            side.Resize += (s, e) => remove.Top = side.ClientSize.Height - remove.Height - 8;

            Panel content = new Panel { Dock = DockStyle.Fill };
            content.Controls.Add(bodyHost);
            content.Controls.Add(side);
            content.Controls.Add(formatBar);

            Panel footer = new Panel { Dock = DockStyle.Bottom, Height = 66, Padding = new Padding(22, 14, 22, 12) };
            Label hint = new Label
            {
                Text = "汇报支持粗体、斜体、下划线和附件。",
                ForeColor = Theme.Muted,
                Font = Theme.Font(8.4F),
                AutoSize = true,
                Location = new Point(22, 24)
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消",
                Size = new Size(84, 38),
                Anchor = AnchorStyles.Top | AnchorStyles.Right,
                BackColor = Theme.Surface,
                ForeColor = Theme.Muted,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton save = new ModernButton
            {
                Text = "提交汇报",
                Size = new Size(104, 38),
                Anchor = AnchorStyles.Top | AnchorStyles.Right
            };
            save.Tag = save.BackColor;
            save.Click += (s, e) =>
            {
                string plain = _body.Text.Trim();
                if (plain.Length == 0 && _files.Count == 0)
                {
                    MessageBox.Show("请填写汇报内容或添加附件。", "内容为空", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                DialogResult = DialogResult.OK;
                Close();
            };
            footer.Controls.Add(hint);
            footer.Controls.Add(cancel);
            footer.Controls.Add(save);
            footer.Resize += (s, e) =>
            {
                save.Left = footer.ClientSize.Width - save.Width - 22;
                cancel.Left = save.Left - cancel.Width - 8;
            };

            Controls.Add(content);
            Controls.Add(footer);
            Controls.Add(header);
            AcceptButton = save;
            CancelButton = cancel;
            RefreshTargetFields();
        }

        public List<Dictionary<string, object>> BuildAttachments()
        {
            List<Dictionary<string, object>> rows = new List<Dictionary<string, object>>();
            foreach (AttachmentItem item in _files)
            {
                rows.Add(new Dictionary<string, object>
                {
                    { "name", item.Name },
                    { "size", item.Size },
                    { "mime", item.Mime },
                    { "data", item.Data }
                });
            }
            return rows;
        }

        private void RefreshTargetFields()
        {
            Dictionary<string, object> due = SelectedDue;
            Dictionary<string, object> schedule = due == null
                ? new Dictionary<string, object>() : JsonUtil.Dict(due, "schedule");
            _progress.Visible = due != null && JsonUtil.Bool(schedule, "need_self_progress");
            _progressLabel.Visible = _progress.Visible;
            _rating.Visible = due != null && JsonUtil.Bool(schedule, "need_self_rating");
            _ratingLabel.Visible = _rating.Visible;
        }

        private void AddAttachment()
        {
            using (OpenFileDialog dialog = new OpenFileDialog { Title = "选择汇报附件", CheckFileExists = true })
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                FileInfo info = new FileInfo(dialog.FileName);
                if (info.Length > 20 * 1024 * 1024)
                {
                    MessageBox.Show("单个附件不能超过 20 MB。", "附件过大", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }
                long total = 0;
                foreach (AttachmentItem existing in _files) total += existing.Size;
                if (total + info.Length > 25 * 1024 * 1024)
                {
                    MessageBox.Show("附件总大小不能超过 25 MB。", "附件过大", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }
                AttachmentItem item = new AttachmentItem
                {
                    Name = info.Name,
                    Size = info.Length,
                    Mime = MimeType(info.Extension),
                    Data = Convert.ToBase64String(File.ReadAllBytes(info.FullName))
                };
                _files.Add(item);
                _attachments.Items.Add(item);
            }
        }

        private void RemoveAttachment()
        {
            int index = _attachments.SelectedIndex;
            if (index < 0 || index >= _files.Count) return;
            _files.RemoveAt(index);
            _attachments.Items.RemoveAt(index);
        }

        private void ToggleSelectionStyle(FontStyle style)
        {
            Font current = _body.SelectionFont ?? _body.Font;
            Font newFont = new Font(current, current.Style ^ style);
            SetSelectionFont(newFont);
        }

        private void SetSelectionFont(Font font)
        {
            if (_body.SelectionLength == 0)
            {
                _body.SelectionFont = font;
                return;
            }
            _body.SelectionFont = font;
            _body.Focus();
        }

        private static ModernButton FormatButton(string text, int width, FontStyle style)
        {
            ModernButton button = new ModernButton
            {
                Text = text,
                Size = new Size(width, 32),
                Margin = new Padding(0, 0, 6, 0),
                Font = Theme.Font(9F, style),
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            button.Tag = button.BackColor;
            return button;
        }

        private static Label SideLabel(string text, int y)
        {
            return new Label
            {
                Text = text,
                Font = Theme.Font(8.5F, FontStyle.Bold),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(0, y)
            };
        }

        private static string MimeType(string extension)
        {
            string ext = (extension ?? "").ToLowerInvariant();
            if (ext == ".png") return "image/png";
            if (ext == ".jpg" || ext == ".jpeg") return "image/jpeg";
            if (ext == ".gif") return "image/gif";
            if (ext == ".pdf") return "application/pdf";
            if (ext == ".txt") return "text/plain";
            if (ext == ".md") return "text/markdown";
            if (ext == ".json") return "application/json";
            if (ext == ".zip") return "application/zip";
            return "application/octet-stream";
        }

        private sealed class TargetItem
        {
            public string Text { get; private set; }
            public Dictionary<string, object> Due { get; private set; }
            public TargetItem(string text, Dictionary<string, object> due) { Text = text; Due = due; }
            public override string ToString() { return Text; }
        }

        private sealed class AttachmentItem
        {
            public string Name { get; set; }
            public long Size { get; set; }
            public string Mime { get; set; }
            public string Data { get; set; }
            public override string ToString() { return Name + "  (" + Math.Round(Size / 1024.0, 1) + " KB)"; }
        }
    }
}
