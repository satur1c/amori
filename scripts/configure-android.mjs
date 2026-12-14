import { access, copyFile, cp, mkdir } from 'node:fs/promises';

const androidApp = 'android/app/src/main';
const artwork = androidApp + '/res/drawable-nodpi';
await access(androidApp + '/AndroidManifest.xml');
await cp('native/android/app/src/main', androidApp, { recursive: true });
await mkdir(artwork, { recursive: true });
await copyFile('icon.png', artwork + '/amori_launch_art.png');
