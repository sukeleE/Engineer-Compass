using System;
using System.Collections.Generic;
using System.IO;

namespace EngineerCompass.Native
{
    public sealed class AppState
    {
        public const string DefaultApiBase = "https://gkjsdh.xyz/api";
        public const string DefaultWebBase = "https://gkjsdh.xyz";

        public ApiClient Api { get; private set; }
        public string Token { get; private set; }
        public Dictionary<string, object> User { get; private set; }
        public List<Dictionary<string, object>> Teams { get; private set; }

        public AppState(string apiBase)
        {
            Api = new ApiClient(string.IsNullOrWhiteSpace(apiBase) ? DefaultApiBase : apiBase);
            Teams = new List<Dictionary<string, object>>();
            RestoreSession();
        }

        public bool IsLoggedIn
        {
            get { return !string.IsNullOrWhiteSpace(Token); }
        }

        public string DisplayName
        {
            get
            {
                if (User == null) return "游客";
                string nickname = JsonUtil.Str(User, "nickname");
                if (!string.IsNullOrWhiteSpace(nickname)) return nickname;
                string username = JsonUtil.Str(User, "username");
                return string.IsNullOrWhiteSpace(username) ? "用户" : username;
            }
        }

        public void SetSession(string token, Dictionary<string, object> user)
        {
            Token = token ?? "";
            User = user ?? new Dictionary<string, object>();
            Api.SetToken(Token);
        }

        public void SaveSession()
        {
            try
            {
                if (!IsLoggedIn)
                {
                    if (File.Exists(SessionFile())) File.Delete(SessionFile());
                    return;
                }
                Dictionary<string, object> session = new Dictionary<string, object>
                {
                    { "token", Token },
                    { "user", User ?? new Dictionary<string, object>() }
                };
                Directory.CreateDirectory(Path.GetDirectoryName(SessionFile()));
                File.WriteAllText(SessionFile(), JsonUtil.Serialize(session));
            }
            catch { }
        }

        private void RestoreSession()
        {
            try
            {
                if (!File.Exists(SessionFile())) return;
                Dictionary<string, object> session = JsonUtil.ParseObject(File.ReadAllText(SessionFile()));
                string token = JsonUtil.Str(session, "token");
                if (string.IsNullOrWhiteSpace(token)) return;
                Token = token;
                User = JsonUtil.Dict(session, "user");
                Api.SetToken(Token);
            }
            catch { }
        }

        private string SessionFile()
        {
            return Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "data", "session.json");
        }

        public void SetUser(Dictionary<string, object> user, List<Dictionary<string, object>> teams)
        {
            User = user ?? new Dictionary<string, object>();
            Teams = teams ?? new List<Dictionary<string, object>>();
        }

        public void SignOut()
        {
            Token = "";
            User = null;
            Teams.Clear();
            Api.SetToken("");
            try
            {
                if (File.Exists(SessionFile())) File.Delete(SessionFile());
            }
            catch { }
        }
    }
}
