import { setAuth } from './auth.js';

const env = import.meta.env || {};
const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
const hostname = typeof window !== 'undefined' && window.location
  ? String(window.location.hostname || '')
  : '';

let previewUser = null;
let teamPreviewUser = null;
try {
  previewUser = env.VITE_PREVIEW_USER_JSON
    ? JSON.parse(String(env.VITE_PREVIEW_USER_JSON))
    : null;
  teamPreviewUser = env.VITE_TEAM_PREVIEW_USER_JSON
    ? JSON.parse(String(env.VITE_TEAM_PREVIEW_USER_JSON))
    : null;
} catch {
  previewUser = null;
  teamPreviewUser = null;
}

const previewToken = String(env.VITE_PREVIEW_TOKEN || '');
const teamPreviewToken = String(env.VITE_TEAM_PREVIEW_TOKEN || '');

export const previewLoginEnabled = (
  env.VITE_PREVIEW_LOGIN === '1'
  && localHosts.has(hostname)
  && !!previewToken
  && !!previewUser
);

export const teamPreviewLoginEnabled = (
  env.VITE_PREVIEW_LOGIN === '1'
  && localHosts.has(hostname)
  && !!teamPreviewToken
  && !!teamPreviewUser
);

export function loginAsPreview() {
  if (!previewLoginEnabled) {
    throw new Error('预览登录未配置');
  }
  setAuth(previewToken, previewUser);
  return previewUser;
}

export function loginAsTeamPreview() {
  if (!teamPreviewLoginEnabled) {
    throw new Error('团队预览登录未配置');
  }
  setAuth(teamPreviewToken, teamPreviewUser);
  return teamPreviewUser;
}
