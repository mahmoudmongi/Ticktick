import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DriveDisabledError, ScopeError, attachmentUploadBody, driveErrorFrom } from './drive.ts';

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
  const err = driveErrorFrom(403, '{"error":{"message":"forbidden"}}');
  assert.ok(!(err instanceof DriveDisabledError));
  assert.match(err.message, /Drive error 403/);
});

test('a 403 about missing scopes is its own error so sync can ask again', () => {
  const body = JSON.stringify({
    error: {
      code: 403,
      message: 'Request had insufficient authentication scopes.',
      errors: [{ reason: 'insufficientPermissions' }],
      details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }],
    },
  });
  const err = driveErrorFrom(403, body);
  assert.ok(err instanceof ScopeError);
  assert.equal(err.message, 'scope');
});

test('server errors are not mistaken for a disabled API', () => {
  const err = driveErrorFrom(500, 'boom');
  assert.ok(!(err instanceof DriveDisabledError));
  assert.equal(err.message, 'Drive error 500: boom');
});

test('binary uploads use a multipart body that keeps the bytes intact', async () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 255, 10, 13]);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const { boundary, body } = attachmentUploadBody('maham-file-abc-report.pdf', blob, 'application/pdf');
  const text = await body.text();
  assert.ok(text.includes(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8`));
  assert.ok(text.includes('"parents":["appDataFolder"]'));
  assert.ok(text.includes('"name":"maham-file-abc-report.pdf"'));
  assert.ok(text.includes('Content-Type: application/pdf'));
  assert.ok(text.endsWith(`\r\n--${boundary}--`));
  assert.ok(body.size > blob.size, 'metadata and boundaries add weight');
  const roundTrip = new Uint8Array(await body.arrayBuffer());
  const tail = roundTrip.slice(roundTrip.length - bytes.length - `\r\n--${boundary}--`.length, roundTrip.length - `\r\n--${boundary}--`.length);
  assert.deepEqual([...tail], [...bytes]);
});
