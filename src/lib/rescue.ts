export const STORE_KEY = 'maham-store-v1';
export const RESCUE_PREFIX = 'maham-rescue-';

const stripParam = () => {
  const url = new URL(window.location.href);
  url.searchParams.delete('reset');
  window.history.replaceState({}, '', url);
};

/**
 * `?reset=1` parks the saved store under a rescue key and boots empty, so a device that
 * cannot reach the settings screen still gets back in. `?reset=all` also drops the caches
 * and the service worker, which is the cure for a half-updated install.
 *
 * Runs on import: the store module rehydrates the moment it is evaluated, so the removal
 * has to happen before that.
 */
export const rescue = (() => {
  if (typeof window === 'undefined') return null;
  const mode = new URLSearchParams(window.location.search).get('reset');
  if (mode !== '1' && mode !== 'all') return null;

  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw) window.localStorage.setItem(`${RESCUE_PREFIX}${Date.now()}`, raw);
    window.localStorage.removeItem(STORE_KEY);
  } catch {
    /* storage may be blocked; the reload below still helps */
  }

  if (mode === 'all') {
    void (async () => {
      const registrations = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
      await Promise.all(registrations.map((registration) => registration.unregister()));
      const keys = (await caches?.keys?.()) ?? [];
      await Promise.all(keys.map((key) => caches.delete(key)));
    })();
  }

  stripParam();
  return mode;
})();

export const rescueMode = rescue;
