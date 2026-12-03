using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace EngineerCompass.Native
{
    public sealed class LoginForm : Form
    {
        private readonly AppState _state;
        private TextBox _email;
        private TextBox _code;
        private TextBox _passwordEmail;
        private TextBox _password;
        private Label _error;
        private Label _hint;
        private ModernButton _emailMode;
        private ModernButton _passwordMode;
        private ModernButton _login;
        private ModernButton _sendCode;
        private ModernButton _github;
        private Panel _emailPanel;
        private Panel _passwordPanel;
        private Panel _brandPanel;
        private RoundedPanel _loginCard;
        private Label _title;
        private Label _subtitle;
        private Label _brandTitle;
        private Label _forgot;
        private Label _guestLink;
        private readonly Timer _timer;
        private bool _emailModeActive = true;
        private bool _githubConfigured;
        private int _countdown;

        public LoginForm(AppState state)
        {
            _state = state;
            Text = "Engineer-Compass 登录";
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(1140, 760);
            MinimumSize = new Size(980, 660);
            BackColor = Theme.Background;
            Font = Theme.Font(9.5F);
            AutoScaleMode = AutoScaleMode.Dpi;
            Theme.DoubleBuffer(this);
            SetStyle(ControlStyles.ResizeRedraw, true);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            Controls.Add(BuildFormArea());
            Controls.Add(BuildBrandArea());
            Resize += (s, e) => {
                if (_brandPanel != null)
                    _brandPanel.Width = Math.Max(310, Math.Min(400, (int)(ClientSize.Width * 0.34)));
                if (_brandTitle != null)
                    _brandTitle.Font = Theme.Font(_brandPanel != null && _brandPanel.Width < 365 ? 17F : 20F, FontStyle.Bold);
                LayoutLoginCard();
                Invalidate(true);
            };

            _timer = new Timer { Interval = 1000 };
            _timer.Tick += (s, e) => {
                _countdown--;
                if (_countdown <= 0)
                {
                    _timer.Stop();
                    _sendCode.Enabled = true;
                    _sendCode.Text = "发送验证码";
                }
                else _sendCode.Text = _countdown + " 秒后重发";
            };

            AcceptButton = _login;
            Shown += async (s, e) => {
                Theme.FadeIn(this);
                string saved = LoadSavedAccount();
                if (!string.IsNullOrWhiteSpace(saved))
                {
                    _email.Text = saved;
                    _passwordEmail.Text = saved;
                    _code.Focus();
                }
                else _email.Focus();
                await DetectGithubAsync();
            };
            FormClosed += (s, e) => _timer.Dispose();
        }

        private Control BuildBrandArea()
        {
            Panel brand = new Panel { Dock = DockStyle.Left, Width = 374, BackColor = Theme.Sidebar };
            _brandPanel = brand;
            Label mark = new Label
            {
                Text = "EC",
                Size = new Size(54, 54),
                Location = new Point(42, 48),
                BackColor = Theme.Primary,
                ForeColor = Color.White,
                TextAlign = ContentAlignment.MiddleCenter,
                Font = Theme.Font(15F, FontStyle.Bold)
            };
            Label title = new Label
            {
                Text = "Engineer-Compass",
                ForeColor = Color.White,
                Font = Theme.Font(20F, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(40, 138)
            };
            _brandTitle = title;
            Label cn = new Label
            {
                Text = "工科竞赛导航桌面工作台",
                ForeColor = Color.FromArgb(151, 187, 181),
                Font = Theme.Font(10.5F),
                AutoSize = true,
                Location = new Point(42, 176)
            };
            Label line = new Label
            {
                BackColor = Color.FromArgb(51, 91, 89),
                Size = new Size(284, 1),
                Location = new Point(42, 222)
            };
            Label features = new Label
            {
                Text = "竞赛时间轴与 AI 备赛\n\n项目小组、任务和群聊\n\n资源预约、采购和报销\n\n原生 WinForms 工作台",
                ForeColor = Color.FromArgb(203, 222, 219),
                Font = Theme.Font(10.2F),
                AutoSize = true,
                Location = new Point(42, 260)
            };
            Label footnote = new Label
            {
                Text = "WEB  ·  WECHAT  ·  WINDOWS\nAll modules run natively.",
                ForeColor = Color.FromArgb(101, 145, 139),
                Font = Theme.Font(8F, FontStyle.Bold),
                AutoSize = true,
                Location = new Point(42, 614)
            };
            brand.Controls.AddRange(new Control[] { mark, title, cn, line, features, footnote });
            return brand;
        }

        private Control BuildFormArea()
        {
            Panel area = new Panel { Dock = DockStyle.Fill, BackColor = Theme.Background, Padding = new Padding(52, 44, 52, 44) };
            RoundedPanel card = new RoundedPanel { Dock = DockStyle.Fill, Padding = new Padding(46, 38, 46, 36) };
            _loginCard = card;
            Label title = new Label { Text = "登录桌面工作台", Font = Theme.Font(19F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(46, 24) };
            Label sub = new Label { Text = "账号与网站、小程序同步，登录后立即读取实时数据。", Font = Theme.Font(9.1F), ForeColor = Theme.Muted, AutoSize = true, Location = new Point(48, 64) };
            _title = title;
            _subtitle = sub;
            _emailMode = ModeButton("邮箱验证码", 48, 103, 154, true);
            _passwordMode = ModeButton("邮箱 + 密码", 210, 103, 154, false);
            _emailMode.Click += (s, e) => SwitchMode(true);
            _passwordMode.Click += (s, e) => SwitchMode(false);

            _emailPanel = new Panel { Location = new Point(48, 157), Size = new Size(520, 176), BackColor = Theme.Surface };
            _email = Input("邮箱地址", 0, 17, 520);
            Label codeLabel = FieldLabel("验证码", 0, 83);
            _code = Input("6 位数字验证码", 0, 108, 340);
            _sendCode = new ModernButton
            {
                Text = "发送验证码",
                Size = new Size(166, 38),
                Location = new Point(354, 107),
                BackColor = Theme.Surface,
                ForeColor = Theme.PrimaryDark,
                HoverColor = Theme.PrimarySoft,
                BorderColor = Theme.Border
            };
            _sendCode.Tag = _sendCode.BackColor;
            _sendCode.Click += async (s, e) => await SendCodeAsync();
            Label emailTip = new Label { Text = "未注册邮箱会自动创建账号。", Font = Theme.Font(8.2F), ForeColor = Theme.Subtle, AutoSize = true, Location = new Point(0, 150) };
            _emailPanel.Controls.Add(codeLabel);
            _emailPanel.Controls.Add(_code);
            _emailPanel.Controls.Add(_sendCode);
            _emailPanel.Controls.Add(InputLabel("邮箱", 0, 0));
            _emailPanel.Controls.Add(_email);
            _emailPanel.Controls.Add(emailTip);

            _passwordPanel = new Panel { Location = new Point(48, 157), Size = new Size(520, 176), BackColor = Theme.Surface, Visible = false };
            _passwordEmail = Input("邮箱地址", 0, 17, 520);
            Label passwordLabel = FieldLabel("密码", 0, 86);
            _password = Input("输入登录密码", 0, 111, 520, true);
            Label register = new Label
            {
                Text = "没有账号？立即注册",
                Font = Theme.Font(8.5F, FontStyle.Bold),
                ForeColor = Theme.PrimaryDark,
                Cursor = Cursors.Hand,
                AutoSize = true,
                Location = new Point(0, 150)
            };
            register.Click += (s, e) => RegisterAccount();
            _passwordPanel.Controls.Add(InputLabel("邮箱", 0, 0));
            _passwordPanel.Controls.Add(_passwordEmail);
            _passwordPanel.Controls.Add(passwordLabel);
            _passwordPanel.Controls.Add(_password);
            _passwordPanel.Controls.Add(register);

            _error = new Label
            {
                Text = "",
                Font = Theme.Font(8.5F),
                ForeColor = Theme.Danger,
                AutoSize = false,
                Size = new Size(520, 30),
                Location = new Point(48, 337)
            };
            _login = new ModernButton { Text = "登录 / 注册", Size = new Size(520, 42), Location = new Point(48, 368) };
            _login.Tag = _login.BackColor;
            _login.Click += async (s, e) => await LoginAsync();

            Label forgot = new Label
            {
                Text = "忘记密码？",
                Font = Theme.Font(8.4F, FontStyle.Bold),
                ForeColor = Theme.Muted,
                Cursor = Cursors.Hand,
                AutoSize = true,
                Location = new Point(500, 420)
            };
            _forgot = forgot;
            forgot.Click += (s, e) => ResetPassword();
            _github = new ModernButton
            {
                Size = new Size(520, 42),
                Location = new Point(48, 446),
                BackColor = Color.FromArgb(36, 41, 47),
                ForeColor = Color.White,
                HoverColor = Color.FromArgb(52, 58, 64),
                BorderColor = Color.FromArgb(36, 41, 47),
                Text = "正在检查 GitHub 登录…",
                Enabled = false
            };
            _github.Tag = _github.BackColor;
            _github.Click += (s, e) => GithubLogin();
            _hint = new Label
            {
                Text = "未注册邮箱会自动创建账号",
                AutoSize = true,
                Font = Theme.Font(7.6F),
                ForeColor = Theme.Subtle,
                Location = new Point(48, 501)
            };
            Label guestLink = new Label
            {
                Text = "先浏览公开竞赛",
                AutoSize = true,
                Font = Theme.Font(8F, FontStyle.Bold),
                ForeColor = Theme.PrimaryDark,
                Cursor = Cursors.Hand,
                Location = new Point(450, 501)
            };
            _guestLink = guestLink;
            guestLink.Click += (s, e) => OpenMain(false);

            card.Controls.AddRange(new Control[] {
                title, sub, _emailMode, _passwordMode, _emailPanel, _passwordPanel,
                _error, _login, forgot, _github, _hint, guestLink
            });
            card.Resize += (s, e) => LayoutLoginCard();
            area.Controls.Add(card);
            card.HandleCreated += (s, e) => LayoutLoginCard();
            return area;
        }

        private void LayoutLoginCard()
        {
            if (_loginCard == null || _emailPanel == null || _login == null) return;
            int available = Math.Max(420, _loginCard.ClientSize.Width - 92);
            int contentWidth = Math.Min(620, available);
            int left = (_loginCard.ClientSize.Width - contentWidth) / 2;
            int verticalOffset = Math.Max(0, (_loginCard.ClientSize.Height - 548) / 2);

            _title.Location = new Point(left, 24 + verticalOffset);
            _subtitle.Location = new Point(left + 2, 64 + verticalOffset);
            _emailMode.Location = new Point(left, 103 + verticalOffset);
            _passwordMode.Location = new Point(left + _emailMode.Width + 8, 103 + verticalOffset);
            _emailPanel.SetBounds(left, 157 + verticalOffset, contentWidth, 176);
            _passwordPanel.SetBounds(left, 157 + verticalOffset, contentWidth, 176);

            _email.Width = contentWidth;
            int codeWidth = Math.Max(220, contentWidth - 176);
            _code.Width = codeWidth;
            _sendCode.Left = codeWidth + 10;
            _passwordEmail.Width = contentWidth;
            _password.Width = contentWidth;

            _error.SetBounds(left, 337 + verticalOffset, contentWidth, 30);
            _login.SetBounds(left, 368 + verticalOffset, contentWidth, 42);
            _forgot.Location = new Point(left + contentWidth - _forgot.Width, 420 + verticalOffset);
            _github.SetBounds(left, 446 + verticalOffset, contentWidth, 42);
            _hint.Location = new Point(left, 501 + verticalOffset);
            _guestLink.Location = new Point(left + contentWidth - _guestLink.Width, 501 + verticalOffset);
            _loginCard.Invalidate(true);
        }

        private Label InputLabel(string text, int x, int y)
        {
            return new Label { Text = text, Font = Theme.Font(8.6F, FontStyle.Bold), ForeColor = Theme.Text, AutoSize = true, Location = new Point(x, y) };
        }

        private Label FieldLabel(string text, int x, int y)
        {
            return InputLabel(text, x, y);
        }

        private TextBox Input(string placeholder, int x, int y, int width, bool password = false)
        {
            return new PlaceholderBox
            {
                PlaceholderText = placeholder,
                Location = new Point(x, y),
                Size = new Size(width, 38),
                Font = Theme.Font(9.7F),
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Theme.Surface,
                ForeColor = Theme.Text,
                UseSystemPasswordChar = password
            };
        }

        private ModernButton ModeButton(string text, int x, int y, int width, bool selected)
        {
            ModernButton b = new ModernButton
            {
                Text = text,
                Size = new Size(width, 36),
                Location = new Point(x, y),
                BackColor = selected ? Theme.Primary : Theme.Surface,
                ForeColor = selected ? Color.White : Theme.Muted,
                HoverColor = selected ? Theme.PrimaryDark : Theme.PrimarySoft,
                BorderColor = selected ? Theme.Primary : Theme.Border
            };
            b.Tag = b.BackColor;
            return b;
        }

        private void SwitchMode(bool emailMode)
        {
            _emailModeActive = emailMode;
            _emailPanel.Visible = emailMode;
            _passwordPanel.Visible = !emailMode;
            _emailMode.BackColor = emailMode ? Theme.Primary : Theme.Surface;
            _emailMode.ForeColor = emailMode ? Color.White : Theme.Muted;
            _emailMode.HoverColor = emailMode ? Theme.PrimaryDark : Theme.PrimarySoft;
            _emailMode.BorderColor = emailMode ? Theme.Primary : Theme.Border;
            _emailMode.Tag = _emailMode.BackColor;
            _passwordMode.BackColor = emailMode ? Theme.Surface : Theme.Primary;
            _passwordMode.ForeColor = emailMode ? Theme.Muted : Color.White;
            _passwordMode.HoverColor = emailMode ? Theme.PrimarySoft : Theme.PrimaryDark;
            _passwordMode.BorderColor = emailMode ? Theme.Border : Theme.Primary;
            _passwordMode.Tag = _passwordMode.BackColor;
            _login.Text = emailMode ? "登录 / 注册" : "登录桌面工作台";
            _error.Text = "";
            if (emailMode) _email.Focus();
            else _passwordEmail.Focus();
        }

        public void ShowEmailLoginMode()
        {
            SwitchMode(true);
        }

        private async Task SendCodeAsync()
        {
            string email = _email.Text.Trim();
            if (!Regex.IsMatch(email, @"^[^\s@]+@[^\s@]+\.[^\s@]+$"))
            {
                _error.Text = "请输入正确的邮箱地址。";
                return;
            }
            _sendCode.Enabled = false;
            _sendCode.Text = "正在发送…";
            _error.Text = "";
            try
            {
                Dictionary<string, object> result = await _state.Api.PostObjectAsync("/auth/send-code", new Dictionary<string, object>
                {
                    { "email", email },
                    { "purpose", "login" }
                });
                string devCode = JsonUtil.Str(result, "dev_code");
                if (!string.IsNullOrWhiteSpace(devCode))
                {
                    _code.Text = devCode;
                    _hint.Text = "开发模式验证码已自动填入";
                }
                else _hint.Text = "验证码已发送，10 分钟内有效";
                _countdown = 60;
                _sendCode.Text = _countdown + " 秒后重发";
                _timer.Start();
            }
            catch (Exception ex)
            {
                _sendCode.Enabled = true;
                _sendCode.Text = "发送验证码";
                _error.Text = ex.Message;
            }
        }

        private async Task LoginAsync()
        {
            _error.Text = "";
            SetBusy(true);
            try
            {
                Dictionary<string, object> result;
                string account;
                if (_emailModeActive)
                {
                    account = _email.Text.Trim();
                    if (!Regex.IsMatch(account, @"^[^\s@]+@[^\s@]+\.[^\s@]+$"))
                        throw new Exception("请输入正确的邮箱地址。");
                    if (!Regex.IsMatch(_code.Text.Trim(), @"^\d{6}$"))
                        throw new Exception("请输入 6 位数字验证码。");
                    result = await _state.Api.PostObjectAsync("/auth/email-login", new Dictionary<string, object>
                    {
                        { "email", account },
                        { "code", _code.Text.Trim() }
                    });
                }
                else
                {
                    account = _passwordEmail.Text.Trim();
                    if (!Regex.IsMatch(account, @"^[^\s@]+@[^\s@]+\.[^\s@]+$"))
                        throw new Exception("请输入正确的邮箱地址。");
                    if (string.IsNullOrWhiteSpace(_password.Text))
                        throw new Exception("请输入登录密码。");
                    result = await _state.Api.PostObjectAsync("/auth/login", new Dictionary<string, object>
                    {
                        { "email", account },
                        { "password", _password.Text }
                    });
                }
                string token = JsonUtil.Str(result, "token");
                Dictionary<string, object> user = JsonUtil.Dict(result, "user");
                if (string.IsNullOrWhiteSpace(token)) throw new Exception("登录响应缺少令牌。");
                _state.SetSession(token, user);
                _state.SaveSession();
                SaveAccount(account);
                OpenMain(true);
            }
            catch (Exception ex)
            {
                _error.Text = ex.Message;
            }
            finally
            {
                SetBusy(false);
            }
        }

        private void RegisterAccount()
        {
            using (RegisterDialog dialog = new RegisterDialog(_state))
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                _state.SetSession(dialog.Token, dialog.User);
                _state.SaveSession();
                SaveAccount(JsonUtil.Str(dialog.User, "email"));
                OpenMain(true);
            }
        }

        private void GithubLogin()
        {
            if (!_githubConfigured) return;
            using (GithubLoginForm dialog = new GithubLoginForm(_state))
            {
                if (dialog.ShowDialog(this) != DialogResult.OK) return;
                _state.SetSession(dialog.Token, dialog.User);
                _state.SaveSession();
                OpenMain(true);
            }
        }

        private async Task DetectGithubAsync()
        {
            try
            {
                Dictionary<string, object> result = await _state.Api.GetObjectAsync("/github/oauth/configured");
                _githubConfigured = JsonUtil.Bool(result, "configured");
                _github.Enabled = _githubConfigured;
                _github.Text = _githubConfigured ? "使用 GitHub 登录" : "GitHub 登录暂不可用";
            }
            catch
            {
                _githubConfigured = false;
                _github.Enabled = false;
                _github.Text = "GitHub 登录暂不可用";
            }
        }

        private void ResetPassword()
        {
            using (ResetPasswordDialog dialog = new ResetPasswordDialog(_state, _emailModeActive ? _email.Text : _passwordEmail.Text))
                dialog.ShowDialog(this);
        }

        private void SetBusy(bool busy)
        {
            _login.Enabled = !busy;
            _login.Text = busy ? "正在登录…" : (_emailModeActive ? "登录 / 注册" : "登录桌面工作台");
            _email.Enabled = !busy;
            _code.Enabled = !busy;
            _passwordEmail.Enabled = !busy;
            _password.Enabled = !busy;
            _sendCode.Enabled = !busy && _countdown <= 0;
        }

        private void OpenMain(bool loggedIn)
        {
            Hide();
            MainForm main = new MainForm(_state, loggedIn ? "home" : "competitions");
            main.FormClosed += (s, e) => Close();
            main.Show();
        }

        private string AccountFile()
        {
            string dir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "data");
            Directory.CreateDirectory(dir);
            return Path.Combine(dir, "account.txt");
        }

        private string LoadSavedAccount()
        {
            try { return File.Exists(AccountFile()) ? File.ReadAllText(AccountFile()).Trim() : ""; }
            catch { return ""; }
        }

        private void SaveAccount(string account)
        {
            try { File.WriteAllText(AccountFile(), account ?? ""); }
            catch { }
        }
    }
}
