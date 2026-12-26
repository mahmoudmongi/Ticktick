import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mdToHtml, noteSnippet } from './markdown.ts';

test('markdown escapes html and keeps only safe links', () => {
  const html = mdToHtml('<script>alert(1)</script>\n\n[bad](javascript:alert(1)) [good](https://a.b)');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('href="javascript'));
  assert.ok(html.includes('href="https://a.b"'));
});

test('markdown renders headings, lists, checkboxes and emphasis', () => {
  const html = mdToHtml('# Title\n\n- one\n- [x] done\n\n**bold** and *soft*');
  assert.ok(html.includes('<h1>Title</h1>'));
  assert.ok(html.includes('<li>one</li>'));
  assert.ok(html.includes('is-done'));
  assert.ok(html.includes('<strong>bold</strong>'));
  assert.ok(html.includes('<em>soft</em>'));
});

test('note snippets drop markdown noise', () => {
  assert.equal(noteSnippet('## Title\n\n- [ ] task one\n- item two'), 'Title task one item two');
  assert.ok(noteSnippet('x'.repeat(300)).endsWith('…'));
});
