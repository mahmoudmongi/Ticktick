import type { Key } from '../i18n';

/** Google's identity script reports raw codes (popup_failed_to_open, …); show words instead */
const KEYS: Record<string, Key> = {
  'popup_failed_to_open': 'authErrPopupBlocked',
  'popup_closed': 'authErrPopupClosed',
  'access_denied': 'authErrDenied',
  'immediate_failed': 'authErrSignInAgain',
  'idpiframe_initialization_failed': 'authErrOrigin',
  'origin_mismatch': 'authErrOrigin',
  'missing-client-id': 'googleNotConfigured',
  'no-client-id': 'googleNotConfigured',
  'offline': 'authErrOffline',
  'auth': 'authErrSignInAgain',
  'no-token': 'authErrSignInAgain',
  'scope': 'authErrScope',
};

export const authErrorKey = (code: string): Key | null => KEYS[code] ?? null;
