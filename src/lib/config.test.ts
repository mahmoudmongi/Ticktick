import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeClientId } from './config.ts';

test('a saved account wins, the deployment client is the fallback', () => {
  assert.equal(activeClientId({ googleClientId: 'own.apps.googleusercontent.com', builtinClientId: 'd.apps.googleusercontent.com' }), 'own.apps.googleusercontent.com');
  assert.equal(activeClientId({ googleClientId: '', builtinClientId: 'd.apps.googleusercontent.com' }), 'd.apps.googleusercontent.com');
  assert.equal(activeClientId({ googleClientId: '  ', builtinClientId: ' d.apps.googleusercontent.com ' }), 'd.apps.googleusercontent.com');
  assert.equal(activeClientId({}), '');
});
