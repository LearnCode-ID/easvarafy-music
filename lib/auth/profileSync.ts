export const PROFILE_CHANGED_EVENT = 'easvarafy:profile-changed';
const KEY = 'easvarafy.profile-invalidation.v1';

/** This is an invalidation hint only: never store or trust a client-supplied role. */
export function notifyProfileChanged(id: string) {
  window.dispatchEvent(new CustomEvent(PROFILE_CHANGED_EVENT, { detail: { id } }));
  try { localStorage.setItem(KEY, JSON.stringify({ id, nonce: crypto.randomUUID() })); } catch { /* same-tab event still works */ }
}
export function onProfileChanged(id: string, refresh: () => void): () => void {
  const sameTab = (event: Event) => { if ((event as CustomEvent).detail?.id === id) refresh(); };
  const otherTab = (event: StorageEvent) => {
    if (event.key !== KEY || !event.newValue) return;
    try { if (JSON.parse(event.newValue).id === id) refresh(); } catch { /* malformed invalidation */ }
  };
  window.addEventListener(PROFILE_CHANGED_EVENT, sameTab);
  window.addEventListener('storage', otherTab);
  return () => { window.removeEventListener(PROFILE_CHANGED_EVENT, sameTab); window.removeEventListener('storage', otherTab); };
}
