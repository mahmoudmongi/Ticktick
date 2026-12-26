import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  htmlToMarkdown,
  parseNoteFiles,
  parseNotesCsv,
  parseNotesJson,
  readZipEntries,
} from './importNotes.ts';

test('a notes JSON export becomes notes with folders and tags', () => {
  const notes = parseNotesJson(
    JSON.stringify({
      notes: [
        { title: 'عقد العميل', content: 'بند الدفع ٣٠٪', folder: 'العمل', tags: ['عقود'], createdAt: 1_700_000_000_000 },
        { name: 'أفكار', text: 'فكرة تطبيق' },
      ],
    }),
  );
  assert.deepEqual(
    notes.map((note) => [note.title, note.body, note.folder ?? null, (note.tags ?? []).join(',')]),
    [
      ['عقد العميل', 'بند الدفع ٣٠٪', 'العمل', 'عقود'],
      ['أفكار', 'فكرة تطبيق', null, ''],
    ],
  );
  assert.equal(notes[0].createdAt, 1_700_000_000_000);
});

test('a notebooks tree keeps its notebook name as the folder', () => {
  const notes = parseNotesJson(
    JSON.stringify({ notebooks: [{ name: 'دراسة', notes: [{ title: 'محاضرة ١', body: 'ملخص' }] }] }),
  );
  assert.deepEqual(notes.map((note) => [note.title, note.folder]), [['محاضرة ١', 'دراسة']]);
});

test('content that is HTML is converted instead of being stored as tags soup', () => {
  const html = '<h1>عقد</h1><p>البند <strong>الأول</strong></p><ul><li>دفعة</li></ul><a href="https://x.test">رابط</a>';
  const markdown = htmlToMarkdown(html);
  assert.match(markdown, /^# عقد/);
  assert.match(markdown, /\*\*الأول\*\*/);
  assert.match(markdown, /- دفعة/);
  assert.match(markdown, /\[رابط\]\(https:\/\/x\.test\)/);
  assert.equal(parseNotesJson(JSON.stringify([{ title: 'ت', content: html }]))[0].body.includes('<h1>'), false);
});

test('a markdown file takes its title from the name and its folder from the path', () => {
  const [note] = parseNoteFiles([{ name: 'العمل/عقد-العميل.md', text: '# عقد\n\nبند الدفع' }]);
  assert.equal(note.title, 'عقد العميل');
  assert.equal(note.folder, 'العمل');
  const [deep] = parseNoteFiles([{ name: 'تصدير-٢٠٢٦/العمل/عقد-العميل.md', text: 'بند' }]);
  assert.equal(deep.folder, 'العمل');
  assert.equal(note.body, '# عقد\n\nبند الدفع');
});

test('a CSV with title and content imports as notes and ignores empty rows', () => {
  const notes = parseNotesCsv('Title,Content,Folder Name,Tags\n"عقد","بند الدفع","العمل","عقود"\n,,,\n');
  assert.deepEqual(notes.map((note) => [note.title, note.body, note.folder, note.tags?.join(',')]), [
    ['عقد', 'بند الدفع', 'العمل', 'عقود'],
  ]);
});

test('a zip of markdown files is read entry by entry', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'notes-'));
  try {
    writeFileSync(join(dir, 'عقد.md'), '# عقد\n\nبند', 'utf8');
    writeFileSync(join(dir, 'أفكار.txt'), 'فكرة', 'utf8');
    writeFileSync(join(dir, 'ignored.png'), 'x', 'utf8');
    const zip = join(dir, 'notes.zip');
    execFileSync('python3', ['-c', `import zipfile,sys; z=zipfile.ZipFile(${JSON.stringify(zip)},'w',zipfile.ZIP_DEFLATED); [z.write(${JSON.stringify(dir)}+'/'+n,n) for n in ['عقد.md','أفكار.txt','ignored.png']]; z.close()`]);
    const buffer = await (await import('node:fs/promises')).readFile(zip);
    const entries = await readZipEntries(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
    assert.deepEqual(entries.map((entry) => entry.name), ['عقد.md', 'أفكار.txt']);
    const notes = parseNoteFiles(entries);
    assert.deepEqual(notes.map((note) => [note.title, note.body]), [
      ['عقد', '# عقد\n\nبند'],
      ['أفكار', 'فكرة'],
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a single wrapping folder in the archive is not turned into a notes folder', () => {
  const notes = parseNoteFiles([
    { name: 'TickTick/العمل/عقد.md', text: 'بند' },
    { name: 'TickTick/شخصي/خطة.md', text: 'خطة' },
  ]);
  assert.deepEqual(notes.map((note) => [note.title, note.folder]), [
    ['عقد', 'العمل'],
    ['خطة', 'شخصي'],
  ]);
});

test('junk input yields no notes instead of throwing', () => {
  assert.deepEqual(parseNotesJson('{not json'), []);
  assert.deepEqual(parseNotesCsv('nothing here'), []);
  assert.deepEqual(parseNoteFiles([{ name: 'photo.jpg', text: 'x' }]), []);
});
