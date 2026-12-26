import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authErrorKey } from './errorText.ts';

test('google script codes turn into readable messages', () => {
  assert.equal(authErrorKey('popup_failed_to_open'), 'authErrPopupBlocked');
  assert.equal(authErrorKey('popup_closed'), 'authErrPopupClosed');
  assert.equal(authErrorKey('access_denied'), 'authErrDenied');
  assert.equal(authErrorKey('no-client-id'), 'googleNotConfigured');
  assert.equal(authErrorKey('offline'), 'authErrOffline');
  assert.equal(authErrorKey('something-else'), null);
});
