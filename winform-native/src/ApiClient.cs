using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace EngineerCompass.Native
{
    public sealed class ApiException : Exception
    {
        public int StatusCode { get; private set; }

        public ApiException(string message, int statusCode) : base(message)
        {
            StatusCode = statusCode;
        }
    }

    public sealed class ApiClient
    {
        private sealed class CacheEntry
        {
            public string Text { get; set; }
            public DateTime ExpiresAt { get; set; }
        }

        private readonly HttpClient _http;
        private readonly Dictionary<string, CacheEntry> _cache = new Dictionary<string, CacheEntry>();
        private string _token;

        public string BaseUrl { get; private set; }

        public ApiClient(string baseUrl)
        {
            BaseUrl = (baseUrl ?? "").TrimEnd('/');
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            _http = new HttpClient();
            _http.Timeout = TimeSpan.FromSeconds(120);
            _http.DefaultRequestHeaders.UserAgent.ParseAdd("EngineerCompass-WinForms/1.0");
        }

        public void SetToken(string token)
        {
            _token = token ?? "";
            _cache.Clear();
        }

        public Task<Dictionary<string, object>> GetObjectAsync(string path)
        {
            return SendAsync("GET", path, null, 45);
        }

        public Task<List<Dictionary<string, object>>> GetRowsAsync(string path)
        {
            return SendRowsAsync("GET", path, null, 45);
        }

        public Task<Dictionary<string, object>> PostObjectAsync(string path, object body, int timeoutSeconds = 45)
        {
            return SendAsync("POST", path, body, timeoutSeconds);
        }

        public Task<Dictionary<string, object>> PutObjectAsync(string path, object body, int timeoutSeconds = 45)
        {
            return SendAsync("PUT", path, body, timeoutSeconds);
        }

        public Task<Dictionary<string, object>> SendPatchAsync(string path, object body, int timeoutSeconds = 45)
        {
            return SendAsync("PATCH", path, body, timeoutSeconds);
        }

        public Task<Dictionary<string, object>> DeleteObjectAsync(string path, int timeoutSeconds = 45)
        {
            return SendAsync("DELETE", path, null, timeoutSeconds);
        }

        public async Task<Dictionary<string, object>> PostFileAsync(string path, string fieldName, string filePath,
            Dictionary<string, string> fields, int timeoutSeconds = 120)
        {
            string url = BaseUrl + (path.StartsWith("/") ? path : "/" + path);
            using (HttpRequestMessage req = new HttpRequestMessage(HttpMethod.Post, url))
            using (MultipartFormDataContent form = new MultipartFormDataContent())
            using (CancellationTokenSource cts = new CancellationTokenSource(TimeSpan.FromSeconds(timeoutSeconds)))
            {
                if (!string.IsNullOrWhiteSpace(_token))
                    req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _token);
                if (fields != null)
                {
                    foreach (KeyValuePair<string, string> pair in fields)
                        form.Add(new StringContent(pair.Value ?? ""), pair.Key);
                }
                byte[] bytes = System.IO.File.ReadAllBytes(filePath);
                ByteArrayContent content = new ByteArrayContent(bytes);
                content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
                form.Add(content, fieldName, System.IO.Path.GetFileName(filePath));
                req.Content = form;
                try
                {
                    HttpResponseMessage resp = await _http.SendAsync(req, cts.Token);
                    using (resp)
                    {
                        string text = await resp.Content.ReadAsStringAsync();
                        if (!resp.IsSuccessStatusCode)
                        {
                            string message = "请求失败（" + (int)resp.StatusCode + "）";
                            try
                            {
                                Dictionary<string, object> err = JsonUtil.ParseObject(text);
                                if (!string.IsNullOrWhiteSpace(JsonUtil.Str(err, "error"))) message = JsonUtil.Str(err, "error");
                            }
                            catch { }
                            throw new ApiException(message, (int)resp.StatusCode);
                        }
                        return JsonUtil.ParseObject(text);
                    }
                }
                catch (OperationCanceledException)
                {
                    throw new Exception("上传或解析超时，请重试。");
                }
            }
        }

        public async Task<byte[]> GetBytesAsync(string path, int timeoutSeconds = 60)
        {
            string url = BaseUrl + (path.StartsWith("/") ? path : "/" + path);
            using (HttpRequestMessage req = new HttpRequestMessage(HttpMethod.Get, url))
            using (CancellationTokenSource cts = new CancellationTokenSource(TimeSpan.FromSeconds(timeoutSeconds)))
            {
                if (!string.IsNullOrWhiteSpace(_token))
                    req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", _token);
                HttpResponseMessage resp;
                try { resp = await _http.SendAsync(req, cts.Token); }
                catch (OperationCanceledException) { throw new Exception("下载超时，请重试。"); }
                catch (Exception ex) { throw new Exception("无法连接服务器：" + ex.Message); }
                using (resp)
                {
                    if (!resp.IsSuccessStatusCode)
                    {
                        string text = await resp.Content.ReadAsStringAsync();
                        string message = "下载失败（" + (int)resp.StatusCode + "）";
                        try
                        {
                            Dictionary<string, object> err = JsonUtil.ParseObject(text);
                            if (!string.IsNullOrWhiteSpace(JsonUtil.Str(err, "error"))) message = JsonUtil.Str(err, "error");
                        }
                        catch { }
                        throw new ApiException(message, (int)resp.StatusCode);
                    }
                    return await resp.Content.ReadAsByteArrayAsync();
                }
            }
        }

        private async Task<Dictionary<string, object>> SendAsync(string method, string path, object body, int timeoutSeconds)
        {
            string text = await SendRawAsync(method, path, body, timeoutSeconds);
            return JsonUtil.ParseObject(text);
        }

        private async Task<List<Dictionary<string, object>>> SendRowsAsync(string method, string path, object body, int timeoutSeconds)
        {
            string text = await SendRawAsync(method, path, body, timeoutSeconds);
            return JsonUtil.ParseRows(text);
        }

        private async Task<string> SendRawAsync(string method, string path, object body, int timeoutSeconds)
        {
            if (method == "GET")
            {
                CacheEntry cached;
                if (_cache.TryGetValue(path, out cached) && cached.ExpiresAt > DateTime.UtcNow)
                    return cached.Text;
            }
            string url = BaseUrl + (path.StartsWith("/") ? path : "/" + path);
            using (HttpRequestMessage req = new HttpRequestMessage(new HttpMethod(method), url))
            using (CancellationTokenSource cts = new CancellationTokenSource(TimeSpan.FromSeconds(timeoutSeconds)))
            {
                if (!string.IsNullOrWhiteSpace(_token))
                {
                    req.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", _token);
                }
                if (body != null)
                {
                    string json = JsonUtil.Serialize(body);
                    req.Content = new StringContent(json, Encoding.UTF8, "application/json");
                }

                HttpResponseMessage resp;
                try
                {
                    resp = await _http.SendAsync(req, cts.Token);
                }
                catch (OperationCanceledException)
                {
                    throw new Exception("请求超时，请检查网络后重试。");
                }
                catch (Exception ex)
                {
                    throw new Exception("无法连接服务器：" + ex.Message);
                }

                using (resp)
                {
                    string text = await resp.Content.ReadAsStringAsync();
                    if (!resp.IsSuccessStatusCode)
                    {
                        string message = "请求失败（" + (int)resp.StatusCode + "）";
                        try
                        {
                            Dictionary<string, object> err = JsonUtil.ParseObject(text);
                            if (!string.IsNullOrWhiteSpace(JsonUtil.Str(err, "error")))
                            {
                                message = JsonUtil.Str(err, "error");
                            }
                        }
                        catch { }
                        throw new ApiException(message, (int)resp.StatusCode);
                    }
                    if (method == "GET")
                    {
                        _cache[path] = new CacheEntry { Text = text, ExpiresAt = DateTime.UtcNow.AddSeconds(12) };
                    }
                    else
                    {
                        _cache.Clear();
                    }
                    return text;
                }
            }
        }
    }
}
