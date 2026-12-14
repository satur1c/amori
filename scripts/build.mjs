import {existsSync,mkdirSync} from 'node:fs';
import {build} from 'esbuild';
for(const f of ['www/index.html','www/app.js','www/routines.js','www/reports.js','www/planner-catalog.js','www/planner.js','www/health.js','www/styles.css']) if(!existsSync(f)) throw Error('Missing '+f);
mkdirSync('www/vendor',{recursive:true});
await build({stdin:{contents:"import QRCode from 'qrcode'; window.QRCode = QRCode;",resolveDir:process.cwd()},bundle:true,platform:'browser',format:'iife',outfile:'www/vendor/qrcode.js',minify:true});
console.log('AMORI web assets verified and QR generator bundled');
