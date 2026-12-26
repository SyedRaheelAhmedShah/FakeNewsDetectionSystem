// Non-secret frontend behavior and feature configuration.
// Backend connection settings (base URL, auth mode) live in ./index.ts —
// that is the single documented place to configure how the app reaches FastAPI.
export const appConfig = {
  name: 'VeriCheck',
  tagline: 'Fake news detection & verification',
  deepLinkScheme: 'vericheck',
  categories: ['All','Politics','Health & Medicine','Showbiz / Sports','Scams & Alerts'],
  // Nearby area presets (services/location.ts) — the selected area is
  // remembered in settings.city, so every preset label must be listed.
  cities: ['All','Rawalpindi','Islamabad','Lahore','Karachi','Faisalabad','Peshawar','Multan','Quetta','Other Cities'],
  // fileBytes matches the backend MAX_UPLOAD_BYTES default (10 MiB); larger
  // uploads are rejected by FastAPI with HTTP 413, so the app stops them early.
  limits: { fileBytes: 10 * 1024 * 1024, claim: 20000, chat: 2000, passwordMin: 8, passwordMax: 128, nameMin: 2, nameMax: 60, emailMax: 254 },
  timing: { apiTimeout: 60000, splash: 650 },
  defaults: { theme: 'light', language: 'en', notifications: false, city: 'All', autoVerify: false },
  languages: [{code:'en',label:'English'},{code:'ur',label:'اردو'}],
  themes: ['light','dark','system'],
  routes: { Home:'Home', Scanner:'Verify', History:'History', Chat:'Chat', Profile:'Profile', Signup:'Create account', ForgotPassword:'Forgot Password', ResetPassword:'Reset Password', ScanResult:'Result', ResultChat:'Result discussion', Learn:'Learn', Sources:'Trusted sources', About:'About' },
} as const;
