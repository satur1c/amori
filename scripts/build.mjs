import {existsSync} from 'node:fs';
for(const f of ['www/index.html','www/app.js','www/styles.css','www/upgrade.js','www/upgrade.css','www/assets/woodland.svg']) if(!existsSync(f)) throw Error('Missing '+f);
console.log('AMORI web assets verified');
