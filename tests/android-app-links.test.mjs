import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { configureAppLinks } from '../scripts/android-app-links.mjs';

test('generated manifest verifies HTTPS playlist/profile links, preserves OAuth, and is idempotent', () => {
  const original = '<manifest><application><activity android:name=".MainActivity"><intent-filter><data android:scheme="com.easvarafy.app" android:host="auth" /></intent-filter></activity></application></manifest>';
  const result = configureAppLinks(original);
  assert.match(result, /android:autoVerify="true"/);
  assert.match(result, /android:host="easvarafy-music.vercel.app"/);
  for (const path of ['/profile/', '/playlist/']) assert.ok(result.includes(`android:pathPrefix="${path}"`));
  assert.match(result, /android:scheme="com.easvarafy.app"/);
  assert.equal(configureAppLinks(result), result);
  assert.throws(() => configureAppLinks('<manifest/>'));
});
test('APK workflow requires persistent signing and never publishes a random debug certificate', () => {
  const workflow = readFileSync('.github/workflows/build-apk.yml', 'utf8');
  assert.match(workflow, /assembleRelease/);
  assert.match(workflow, /verify-android-signing.mjs/);
  assert.doesNotMatch(workflow, /assembleDebug|outputs\/apk\/debug/);
  for (const key of ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD']) {
    assert.ok(workflow.includes(`secrets.${key}`));
  }
});
test('manifest upgrade replaces the old filter, adds home/Blend, never claims the whole domain', () => {
  const legacy = '<manifest><application><activity><!-- Easvarafy verified content links --><intent-filter android:autoVerify="true"><data android:scheme="https"/><data android:pathPrefix="/playlist/"/></intent-filter></activity></application></manifest>';
  const result = configureAppLinks(legacy);
  assert.equal((result.match(/android:autoVerify="true"/g) || []).length, 1);
  for (const path of ['/', '/blend', '/explore']) assert.ok(result.includes(`android:path="${path}"`));
  assert.ok(!result.includes('android:pathPrefix="/"'));
  assert.equal(configureAppLinks(result), result);
});

 test('QR camera is optional, gesture-gated and requests no microphone capability',async()=>{
  const {configureQrCamera}=await import('../scripts/android-qr-camera.mjs');
  const result=configureQrCamera('<manifest><application/></manifest>');
  assert.match(result,/<uses-permission android:name="android.permission.CAMERA"/);
  assert.match(result,/<uses-feature android:name="android.hardware.camera" android:required="false"/);
  assert.doesNotMatch(result,/RECORD_AUDIO|MODIFY_AUDIO_SETTINGS/);
  assert.equal(configureQrCamera(result),result);
  assert.throws(()=>configureQrCamera('<manifest/>'));
  const script=readFileSync('scripts/configure-android.mjs','utf8');
  assert.match(script,/configureQrCamera\(configureAppLinks/);
 });
