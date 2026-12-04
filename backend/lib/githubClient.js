// GitHub OAuth 极简客户端（账号绑定 + 一键登录：换 token、拉身份、拉已验证邮箱；不做 token 刷新/仓库操作）
// 配置走 env：GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET，可选 GITHUB_REDIRECT_URI /
//   GITHUB_FRONTEND_ORIGIN（dev 同源回调）/ GITHUB_API_ORIGIN（测试 mock 口子）
// token 不落库（只留前 8 位排障）——身份绑定后不再需要它；失效了用户解绑重绑即可。
import https from 'node:https';
import http from 'node:http';

const APP_ORIGIN = process.env.GITHUB_API_ORIGIN || 'https://github.com';
const API_ORIGIN = process.env.GITHUB_API_ORIGIN || 'https://api.github.com';
// ⚠️ GITHUB_API_ORIGIN 同时改站点源与 API 源（测试 mock 用）：假服务器必须在同端口伺候
//   POST /login/oauth/access_token、GET /user、GET /user/emails 三条路径。
const FETCH_TIMEOUT_MS = 15000;
const CONNECT_IPS = [...new Set(String(
  process.env.GITHUB_CONNECT_IPS || process.env.GITHUB_CONNECT_IP || ''
).split(',').map((x) => x.trim()).filter(Boolean))];
const OAUTH_ATTEMPT_TIMEOUT_MS = 8000;

export const configured = () => !!(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
export const clientId = () => process.env.GITHUB_CLIENT_ID || '';
export const webOrigin = () => APP_ORIGIN;

function postJsonOnce(target, payload, headers, connectIp) {
  const isHttps = target.protocol === 'https:';
  return new Promise((resolve, reject) => {
    const client = isHttps ? https : http;
    const req = client.request({
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || (isHttps ? 443 : 80),
      path: `${target.pathname}${target.search}`,
      method: 'POST',
      servername: target.hostname,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        ...headers,
      },
      ...(connectIp && isHttps && target.hostname === 'github.com' ? {
        lookup(hostname, options, callback) {
          if (typeof options === 'function') {
            callback = options;
            options = {};
          }
          if (options?.all) return callback(null, [{ address: connectIp, family: 4 }]);
          return callback(null, connectIp, 4);
        },
      } : {}),
    }, (resp) => {
      let raw = '';
      resp.setEncoding('utf8');
      resp.on('data', (chunk) => { raw += chunk; });
      resp.on('end', () => {
        let json = {};
        try { json = JSON.parse(raw || '{}'); } catch { /* empty/non-JSON */ }
        if (resp.statusCode < 200 || resp.statusCode >= 300 || json.error) {
          reject(new Error(json.error_description || json.error || `GitHub HTTP ${resp.statusCode}`));
          return;
        }
        resolve(json);
      });
    });
    req.setTimeout(connectIp ? OAUTH_ATTEMPT_TIMEOUT_MS : FETCH_TIMEOUT_MS,
      () => req.destroy(new Error('GitHub OAuth 连接超时')));
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function postJson(url, body, headers = {}) {
  const target = new URL(url);
  const payload = JSON.stringify(body);
  const candidates = CONNECT_IPS.length && target.protocol === 'https:' && target.hostname === 'github.com'
    ? CONNECT_IPS
    : [''];
  let lastError;
  for (const connectIp of candidates) {
    try {
      return await postJsonOnce(target, payload, headers, connectIp);
    } catch (error) {
      lastError = error;
      if (!/超时|timeout|ECONN|ENOTFOUND|EAI_AGAIN|socket hang up/i.test(String(error?.message || error))) {
        throw error;
      }
    }
  }
  throw lastError || new Error('GitHub OAuth 连接失败');
}

// code → access_token（Web application flow）
export async function exchangeCode(code, redirectUri) {
  return postJson(`${APP_ORIGIN}/login/oauth/access_token`, {
    client_id: clientId(),
    client_secret: process.env.GITHUB_CLIENT_SECRET,
    code: String(code || ''),
    redirect_uri: redirectUri,
  });
}

const authHeaders = (accessToken) => ({
  'Authorization': `Bearer ${accessToken}`,
  'Accept': 'application/vnd.github+json',
  'User-Agent': 'Engineer-Compass',
  'X-GitHub-Api-Version': '2022-11-28',
});

// Bearer token → GitHub 用户身份
export async function fetchGithubUser(accessToken) {
  const resp = await fetch(`${API_ORIGIN}/user`, {
    headers: authHeaders(accessToken),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!resp.ok) throw new Error(`获取 GitHub 用户信息失败：HTTP ${resp.status}`);
  return resp.json();
}

// Bearer token → 邮箱列表 [{email, primary, verified, visibility}]（一键登录按已验证主邮箱匹配本站账号）
export async function fetchGithubEmails(accessToken) {
  const resp = await fetch(`${API_ORIGIN}/user/emails`, {
    headers: authHeaders(accessToken),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!resp.ok) throw new Error(`获取 GitHub 邮箱列表失败：HTTP ${resp.status}`);
  return resp.json();
}
