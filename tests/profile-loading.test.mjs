import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('APK builds are manual-only, with no push/PR/release triggers', async () => {
  const workflow = await readFile('.github/workflows/build-apk.yml', 'utf8');
  const events = workflow.split('\non:')[1].split('\nconcurrency:')[0];
  assert.match(events, /workflow_dispatch:/);
  assert.doesNotMatch(events, /\b(push|pull_request|release|schedule):/);
});
test('startup and screen loading use content skeletons instead of duplicate branded loading', async () => {
  for (const file of ['app/(user)/layout.tsx', 'components/install/AppDistributionGate.tsx', 'components/EasvarafyShell.tsx']) {
    const content = await readFile(file, 'utf8');
    assert.doesNotMatch(content, /Memuat Easvarafy|Memuat tampilan/);
    assert.match(content, /PageSkeleton/);
  }
  assert.match(await readFile('components/PlaylistLanding.tsx', 'utf8'), /<DetailViewSkeleton/);
  assert.match(await readFile('components/ProfileView.tsx', 'utf8'), /<PageSkeleton variant="profile"/);
});
