const fs = require('node:fs');
const path = require('node:path');
const url = (process.env.API_BASE_URL || 'http://10.0.2.2:8000').trim().replace(/\/+$/, '');
if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/i.test(url)) throw new Error('Use an HTTPS origin or local debug HTTP origin');
const target = path.join(__dirname, '../src/config/runtime.ts');
fs.writeFileSync(target, 'export const runtimeConfig = ' + JSON.stringify({apiBaseUrl:url,developmentPreview:process.env.DEVELOPMENT_PREVIEW === 'true'}) + ';\n');
console.log('Backend origin: ' + url + '\nUpdated: ' + target);
