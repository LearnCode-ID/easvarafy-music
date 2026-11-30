import config from '../config/android-app-links.json' with { type: 'json' };

export function configureAppLinks(manifest) {
  const marker = '<!-- Easvarafy verified content links -->';
  // Replace our own filter when upgrading an already generated Android project.
  manifest = manifest.replace(/<!-- Easvarafy verified content links -->\s*<intent-filter[\s\S]*?<\/intent-filter>/g, '');
  if (!manifest.includes('</activity>')) throw new Error('Cannot register App Links: activity missing');
  return manifest.replace(/\s*<\/activity>/, `\n            ${marker}
            <intent-filter android:autoVerify="true">
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="https" />
                <data android:host="${config.host}" />
                <data android:path="/" />
                <data android:path="/explore" />
                <data android:path="/explore/" />
                <data android:path="/blend" />
                <data android:path="/blend/" />
                <data android:pathPrefix="/playlist/" />
                <data android:pathPrefix="/profile/" />
            </intent-filter>
        </activity>`);
}
