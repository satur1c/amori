import {existsSync} from 'node:fs';
for(const f of ['www/index.html','www/app.js','www/styles.css']) if(!existsSync(f)) throw Error('Missing '+f);
console.log('AMORI web assets verified');

import {mkdirSync,copyFileSync} from 'node:fs';
mkdirSync('www/vendor',{recursive:true});
copyFileSync('node_modules/qrcode/build/qrcode.js','www/vendor/qrcode.js');
