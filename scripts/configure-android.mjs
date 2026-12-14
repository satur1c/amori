import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';

const androidApp = 'android/app/src/main';
const artwork = androidApp + '/res/drawable-nodpi';
const manifestPath = androidApp + '/AndroidManifest.xml';
const manifest = await readFile(manifestPath, 'utf8');
if (!manifest.includes('android:name=".WeeklyHighlightsReceiver"')) {
  if (!manifest.includes('</application>') || !manifest.includes('</manifest>')) throw new Error('Unexpected Android manifest');
  await writeFile(manifestPath, manifest
    .replace('    </application>', `        <receiver android:name=".WeeklyHighlightsReceiver" android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
                <action android:name="android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED" />
            </intent-filter>
        </receiver>
    </application>`)
    .replace('</manifest>', '    <uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />\n</manifest>'));
}
const configuredManifest = await readFile(manifestPath,'utf8');
if (!configuredManifest.includes('android.permission.CAMERA')) {
  await writeFile(manifestPath, configuredManifest.replace('</manifest>',
    '    <uses-permission android:name="android.permission.CAMERA" />\n'+
    '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>'));
}
await cp('native/android/app/src/main', androidApp, { recursive: true });
await mkdir(artwork, { recursive: true });
await copyFile('icon.png', artwork + '/amori_launch_art.png');
