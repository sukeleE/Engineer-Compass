using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class CompleteBookingDialog : Form
    {
        private readonly TextBox _file;
        private readonly TextBox _purpose;

        public string ReturnImage { get; private set; }
        public string Purpose { get { return _purpose.Text.Trim(); } }

        public CompleteBookingDialog(Dictionary<string, object> booking)
        {
            ReturnImage = "";
            Text = "登记归还";
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ClientSize = new Size(540, 360);
            BackColor = Theme.Background;
            Font = Theme.Font(9F);
            AutoScaleMode = AutoScaleMode.Dpi;
            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(24) };
            Label title = new Label
            {
                Text = "完成使用并登记归还",
                Font = Theme.Font(15F, FontStyle.Bold),
                ForeColor = Theme.Text,
                AutoSize = true,
                Location = new Point(24, 20)
            };
            Label sub = new Label
            {
                Text = JsonUtil.Str(booking, "resource_name") + " · " + JsonUtil.Str(booking, "start_time") + " ~ " + JsonUtil.Str(booking, "end_time"),
                Font = Theme.Font(8.6F),
                ForeColor = Theme.Muted,
                AutoSize = true,
                Location = new Point(26, 52)
            };
            Label p = new Label { Text = "归还备注", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 90) };
            _purpose = new PlaceholderBox
            {
                PlaceholderText = "例如：设备完好，已放回原位",
                Location = new Point(26, 113),
                Size = new Size(470, 34),
                Font = Theme.Font(9.2F)
            };
            Label f = new Label { Text = "归还照片（可选）", Font = Theme.Font(8.8F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(26, 160) };
            _file = new TextBox { ReadOnly = true, Location = new Point(26, 183), Size = new Size(360, 34), Font = Theme.Font(9F), BorderStyle = BorderStyle.FixedSingle, BackColor = Color.White };
            ModernButton browse = new ModernButton
            {
                Text = "选择图片", Size = new Size(96, 34), Location = new Point(400, 183),
                BackColor = Theme.Surface, ForeColor = Theme.PrimaryDark, HoverColor = Theme.PrimarySoft, BorderColor = Theme.Border
            };
            browse.Tag = browse.BackColor;
            browse.Click += (s, e) =>
            {
                using (OpenFileDialog dialog = new OpenFileDialog { Title = "选择归还照片", Filter = "图片|*.png;*.jpg;*.jpeg;*.webp" })
                {
                    if (dialog.ShowDialog(this) != DialogResult.OK) return;
                    FileInfo info = new FileInfo(dialog.FileName);
                    if (info.Length > 280 * 1024)
                    {
                        MessageBox.Show("照片压缩后不能超过约 280KB，请选择更小的图片。", "图片过大", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                        return;
                    }
                    _file.Text = dialog.FileName;
                    ReturnImage = "data:" + Mime(dialog.FileName) + ";base64," + Convert.ToBase64String(File.ReadAllBytes(dialog.FileName));
                }
            };
            ModernButton cancel = new ModernButton
            {
                Text = "取消", Size = new Size(88, 38), Location = new Point(304, 276),
                BackColor = Theme.Surface, ForeColor = Theme.Muted, HoverColor = Theme.PrimarySoft, BorderColor = Theme.Border
            };
            cancel.Tag = cancel.BackColor;
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; Close(); };
            ModernButton complete = new ModernButton { Text = "确认归还", Size = new Size(96, 38), Location = new Point(400, 276) };
            complete.Tag = complete.BackColor;
            complete.Click += (s, e) => { DialogResult = DialogResult.OK; Close(); };
            card.Controls.AddRange(new Control[] { title, sub, p, _purpose, f, _file, browse, cancel, complete });
            Panel host = new Panel { Dock = DockStyle.Fill, Padding = new Padding(14) };
            host.Controls.Add(card);
            Controls.Add(host);
            AcceptButton = complete;
            CancelButton = cancel;
        }

        private static string Mime(string path)
        {
            string ext = Path.GetExtension(path).ToLowerInvariant();
            if (ext == ".png") return "image/png";
            if (ext == ".webp") return "image/webp";
            return "image/jpeg";
        }
    }
}
