/**
 * Writes front-end/src/config/runtime.ts (the build-time backend origin).
 *
 * Usage (PowerShell, one line at a time):
 *   $env:API_BASE_URL = "http://10.0.2.2:8000"      # Android emulator (default)
 *   $env:API_BASE_URL = "http://localhost:8000"     # iOS simulator
 *   $env:API_BASE_URL = "http://192.168.1.10:8000"  # physical device, same Wi-Fi (your PC LAN IP)
 *   $env:API_BASE_URL = "https://api.example.com"   # production (HTTPS only)
 *   npm run configure
 *
 * Optional: $env:DEVELOPMENT_PREVIEW = "true" enables clearly-labelled demo
 * samples in development builds. It never fabricates verification results.
 *
 * Rules: HTTPS anywhere; plain HTTP only for localhost / emulator / private
 * LAN addresses (development). No credentials, paths, queries or fragments --
 * this value is an origin, and it must never contain an API key. Provider
 * keys live only in the backend .env.
 *
 * Note: the in-app Settings -> Backend server field overrides this default at
 * runtime, so most users never need to re-run this script.
 */
const fs = require('node:fs');
const path = require('node:path');

const raw = (process.env.API_BASE_URL || 'http://10.0.2.2:8000').trim();

function fail(message) {
  throw new Error(
    message +
      '\nGot: ' +
      JSON.stringify(raw) +
      '\nUse an HTTPS origin, or a local/LAN HTTP origin such as ' +
      'http://10.0.2.2:8000 (emulator), http://localhost:8000 (iOS simulator) ' +
      'or http://192.168.1.10:8000 (physical device).'
  );
}

let url;
try {
  url = new URL(raw);
} catch (e) {
  fail('API_BASE_URL is not a valid URL.');
}

if (url.username || url.password) {
  fail('API_BASE_URL must not contain credentials.');
}
if (url.pathname !== '/' && url.pathname !== '') {
  fail('API_BASE_URL must be an origin without a path.');
}
if (url.search || url.hash) {
  fail('API_BASE_URL must not contain a query string or fragment.');
}

const host = url.hostname.toLowerCase();
const isPrivateLan =
  /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
  /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
  /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host);
const isLocalHttpHost =
  host === 'localhost' ||
  host === '127.0.0.1' ||
  host === '10.0.2.2' ||
  isPrivateLan;

if (url.protocol === 'https:') {
  // Any HTTPS origin is fine.
} else if (url.protocol === 'http:' && isLocalHttpHost) {
  console.warn(
    'Warning: plain HTTP is for local development only. ' +
      'Android release builds block cleartext traffic by default; use HTTPS in production.'
  );
} else {
  fail('Only HTTPS origins, or local/LAN HTTP origins, are allowed.');
}

const origin = url.origin;
const target = path.join(__dirname, '../src/config/runtime.ts');
fs.writeFileSync(
  target,
  'export const runtimeConfig = ' +
    JSON.stringify({
      apiBaseUrl: origin,
      developmentPreview: process.env.DEVELOPMENT_PREVIEW === 'true'
    }) +
    ';\n',
);
console.log('Backend origin: ' + origin + '\nUpdated: ' + target);
