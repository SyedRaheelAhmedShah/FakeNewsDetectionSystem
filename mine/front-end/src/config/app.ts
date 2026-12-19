// Non-secret frontend behavior and feature configuration.
export const appConfig = {
  name: 'VeriCheck',
  tagline: 'Fake news detection & verification',
  deepLinkScheme: 'vericheck',
  categories: ['All','Politics','Health & Medicine','Showbiz / Sports','Scams & Alerts'],
  cities: ['All','Rawalpindi','Islamabad','Lahore','Karachi','Other Cities'],
  limits: { fileBytes: 25 * 1024 * 1024, claim: 20000, chat: 2000, passwordMin: 6, passwordMax: 128, nameMin: 2, nameMax: 60, emailMax: 254, otpDigits: 6 },
  timing: { apiTimeout: 60000, otpCooldown: 60, splash: 650 },
  defaults: { theme: 'light', language: 'en', notifications: false, city: 'All', autoVerify: false },
  languages: [{code:'en',label:'English'},{code:'ur',label:'اردو'}],
  themes: ['light','dark','system'],
  routes: { Home:'Home', Scanner:'Verify', History:'History', Chat:'Chat', Profile:'Profile', Signup:'Create account', ForgotPassword:'Forgot Password', OTP:'OTP Verification', ResetPassword:'Reset Password', ScanResult:'Result', ResultChat:'Result discussion', Learn:'Learn', Sources:'Trusted sources', About:'About' },
} as const;
