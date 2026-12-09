/** Source configuration only; does not generate/build or install an APK. */
export function configureQrCamera(manifest) {
  if (!manifest.includes('</manifest>')) throw new Error('Android manifest is incomplete.');
  let result = manifest;
  // Capacitor's WebChromeClient requests runtime CAMERA permission only after
  // getUserMedia({ video: ..., audio: false }) from the scanner gesture.
  if (!result.includes('android.permission.CAMERA')) {
    result = result.replace('</manifest>', '    <uses-permission android:name="android.permission.CAMERA" />\n</manifest>');
  }
  // Scanning an uploaded image works even on a device without a camera.
  if (!result.includes('android.hardware.camera')) {
    result = result.replace('</manifest>', '    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>');
  }
  return result;
}
