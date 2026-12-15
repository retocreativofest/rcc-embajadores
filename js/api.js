const API_URL_KEY = 'rcc_apps_script_url_v1';

// Puedes pegar aquí directamente la URL /exec de tu Google Apps Script antes de subir a GitHub Pages:
export const DEFAULT_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyMhyegwapvy7VFM3uaK0wEqRsc2a9KrhQeP47JRveGNDynncI-tE3X7bJqNLCSAQXGQA/exec';

export function getAppsScriptUrl() {
  return localStorage.getItem(API_URL_KEY) || DEFAULT_APPS_SCRIPT_URL;
}

export function setAppsScriptUrl(url) {
  localStorage.setItem(API_URL_KEY, String(url || '').trim());
}

export function isCloudEnabled() {
  return Boolean(getAppsScriptUrl());
}

export async function apiGet(params = {}) {
  const baseUrl = getAppsScriptUrl();
  if (!baseUrl) return { ok: false, offline: true };

  const url = new URL(baseUrl);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));
  const res = await fetch(url.toString(), { method: 'GET' });
  return res.json();
}

export async function apiPost(payload = {}) {
  const baseUrl = getAppsScriptUrl();
  if (!baseUrl) return { ok: false, offline: true };

  // text/plain evita CORS preflight (OPTIONS) en Google Apps Script
  const res = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  return res.json();
}
