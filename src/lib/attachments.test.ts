import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ATTACHMENT_BYTES,
  attachmentDriveName,
  attachmentError,
  attachmentsPendingUpload,
  fileSizeText,
  orphanAttachmentFiles,
} from './attachments.ts';
import type { TaskAttachment } from '../types.ts';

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

const meta = (over: Partial<TaskAttachment> = {}): TaskAttachment => ({
  id: 'att1',
  name: 'report.pdf',
  type: 'application/pdf',
  size: 1024,
  addedAt: 1,
  ...over,
});

test('only attachments without a Drive id are queued for upload', () => {
  const tasks = [
    { id: 't1', attachments: [meta({ id: 'a1' }), meta({ id: 'a2', driveId: 'drive2' })] },
    { id: 't2', attachments: [meta({ id: 'a3' })] },
    { id: 't3' },
  ];
  const pending = attachmentsPendingUpload(tasks);
  assert.deepEqual(
    pending.map((p) => [p.taskId, p.meta.id]),
    [
      ['t1', 'a1'],
      ['t2', 'a3'],
    ],
  );
});

test('a drive id is remembered on the attachment so other devices can fetch it', () => {
  const synced = meta({ driveId: 'file-123', uploadedAt: 2 });
  assert.equal(attachmentsPendingUpload([{ id: 't1', attachments: [synced] }]).length, 0);
});

test('the Drive object name is unique per attachment and safe for the API', () => {
  const name = attachmentDriveName(meta({ id: 'abc', name: 'تقرير/الاجتماع: نسخة*.pdf' }));
  assert.ok(name.startsWith('maham-file-abc-'));
  assert.ok(!/[/:*?"<>|]/.test(name));
  assert.ok(name.includes('تقرير_الاجتماع_ نسخة_.pdf'));
  assert.notEqual(name, attachmentDriveName(meta({ id: 'xyz', name: 'تقرير/الاجتماع: نسخة*.pdf' })));
  assert.ok(attachmentDriveName(meta({ id: 'abc', name: 'x'.repeat(200) })).length <= 100);
});

test('orphan pruning keeps referenced files, fresh files and foreign files', () => {
  const now = Date.parse('2026-12-26T12:00:00Z');
  const old = '2026-12-20T00:00:00Z';
  const fresh = '2026-12-26T11:00:00Z';
  const files = [
    { id: 'used', name: 'maham-file-a1-old.pdf', modifiedTime: old },
    { id: 'stale', name: 'maham-file-a2-old.pdf', modifiedTime: old },
    { id: 'tiny-new', name: 'maham-file-a3-new.pdf', modifiedTime: fresh },
    { id: 'backup', name: 'maham-backup.json', modifiedTime: old },
    { id: 'nodate', name: 'maham-file-a4-unknown.pdf' },
  ];
  const tasks = [{ attachments: [meta({ id: 'a1', driveId: 'used' })] }];
  assert.deepEqual(
    orphanAttachmentFiles(files, tasks, now).map((f) => f.id),
    ['stale'],
  );
});
