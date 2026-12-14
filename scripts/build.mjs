import {existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {build} from 'esbuild';
for(const f of ['www/index.html','www/app.js','www/routines.js','www/reports.js','www/planner-catalog.js','www/planner.js','www/health.js','www/qr.js','www/spaces.js','www/recipes.js','www/finance.js','www/finance-files.js','www/support.js','www/connections.js','www/reminders.js','www/styles.css']) if(!existsSync(f)) throw Error('Missing '+f);
mkdirSync('www/vendor',{recursive:true});
const run = process.env.GITHUB_RUN_NUMBER;
writeFileSync('www/vendor/amori-build.js', 'window.amoriBuild = '+JSON.stringify(/^\d+$/.test(run ?? '') ? '1.0.'+run : null)+';\n');
await build({stdin:{contents:"import QRCode from 'qrcode'; import jsQR from 'jsqr'; import {jsPDF} from 'jspdf'; window.QRCode = QRCode; window.decodeAMORIQr = jsQR; window.AMORIPdf = jsPDF;",resolveDir:process.cwd()},bundle:true,platform:'browser',format:'iife',outfile:'www/vendor/qrcode.js',minify:true});
console.log('AMORI web assets verified and QR generator bundled');
