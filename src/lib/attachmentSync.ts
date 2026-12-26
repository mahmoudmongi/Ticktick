import type { TaskAttachment } from '../types.ts';
import { deleteFile, downloadBinary, listFiles, uploadBinary } from './drive.ts';
import { ensureToken } from './google.ts';
import { ATTACHMENT_PREFIX, attachmentDriveName, orphanAttachmentFiles } from './attachments.ts';

/** uploads the bytes and returns the Drive id; the caller stores it on the task */
export const uploadAttachment = async (token: string, meta: TaskAttachment, blob: Blob) => {
  const file = await uploadBinary(token, attachmentDriveName(meta), blob, meta.type || 'application/octet-stream');
  return file.id;
};

export const downloadAttachmentBytes = async (meta: TaskAttachment, token: string) => {
  if (!meta.driveId) return null;
  return downloadBinary(token, meta.driveId);
};

/** remote cleanup for a detached or destroyed attachment; never throws */
/** deletes Drive copies whose task attachment is gone; guarded so a filesystem listing replaces the manual cleanup */
export const pruneOrphanFiles = async (token: string, tasks: { attachments?: TaskAttachment[] }[]) => {
  const files = await listFiles(token, `name contains '${ATTACHMENT_PREFIX}' and trashed = false`);
  const orphans = orphanAttachmentFiles(files, tasks);
  for (const file of orphans) {
    await deleteFile(token, file.id).catch(() => undefined);
  }
  return orphans.length;
};

export const forgetAttachment = async (driveId: string | undefined, googleClientId: string | null) => {
  if (!driveId || !googleClientId) return;
  try {
    const token = await ensureToken(googleClientId);
    await deleteFile(token.accessToken, driveId);
  } catch {
    // the file stays in appDataFolder; the next full sync prunes orphans
  }
};

