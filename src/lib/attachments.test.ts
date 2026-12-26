import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ATTACHMENT_BYTES, attachmentError, fileSizeText } from './attachments.ts';

test('file sizes read naturally', () => {
  assert.equal(fileSizeText(0), '0 KB');
  assert.equal(fileSizeText(900), '900 B');
  assert.equal(fileSizeText(2048), '2.0 KB');
  assert.equal(fileSizeText(150 * 1024), '150 KB');
  assert.equal(fileSizeText(3 * 1024 * 1024), '3.0 MB');
  assert.equal(fileSizeText(12 * 1024 * 1024), '12 MB');
});

test('attachments are capped at eight megabytes and may not be empty', () => {
  assert.equal(attachmentError({ size: 1024 }), null);
  assert.equal(attachmentError({ size: MAX_ATTACHMENT_BYTES }), null);
  assert.equal(attachmentError({ size: MAX_ATTACHMENT_BYTES + 1 }), 'fileTooBig');
  assert.equal(attachmentError({ size: 0 }), 'fileEmpty');
});
