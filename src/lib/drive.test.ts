import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DriveDisabledError, driveErrorFrom } from './drive.ts';

const disabledBody = JSON.stringify({
  error: {
    code: 403,
    message: 'Google Drive API has not been used in project 821946280391 before or it is disabled.',
    errors: [{ reason: 'accessNotConfigured' }],
    status: 'PERMISSION_DENIED',
    details: [{ reason: 'SERVICE_DISABLED', metadata: { containerInfo: '821946280391' } }],
  },
});

test('recognises a disabled Drive API and keeps the project number', () => {
  const err = driveErrorFrom(403, disabledBody);
  assert.ok(err instanceof DriveDisabledError);
  assert.equal(err.project, '821946280391');
});

test('other 403 responses stay generic', () => {
  const err = driveErrorFrom(403, '{"error":{"message":"insufficientPermissions"}}');
  assert.ok(!(err instanceof DriveDisabledError));
  assert.match(err.message, /Drive error 403/);
});

test('server errors are not mistaken for a disabled API', () => {
  const err = driveErrorFrom(500, 'boom');
  assert.ok(!(err instanceof DriveDisabledError));
  assert.equal(err.message, 'Drive error 500: boom');
});
