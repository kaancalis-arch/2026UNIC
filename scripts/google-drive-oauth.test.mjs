import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uploadStudentDocumentToDrive, deleteDriveFile } from '../supabase/functions/_shared/googleDrive.ts';

// Node 22.18+ can execute this isolated TypeScript helper without a Deno install.
const config = {
  GOOGLE_DRIVE_CLIENT_ID: 'test-client',
  GOOGLE_DRIVE_CLIENT_SECRET: 'test-secret',
  GOOGLE_DRIVE_REFRESH_TOKEN: 'test-refresh',
  GOOGLE_DRIVE_ROOT_FOLDER_ID: 'root-folder',
};
function setup(t, env, handler) {
  const originalDeno = globalThis.Deno;
  const originalFetch = globalThis.fetch;
  globalThis.Deno = { env: { get: key => env[key] } };
  globalThis.fetch = handler;
  t.after(() => { globalThis.Deno = originalDeno; globalThis.fetch = originalFetch; });
}
test('OAuth uploads use the refresh grant and the selected student folder', async t => {
  const calls = [];
  setup(t, config, async (url, init) => {
    calls.push({ url: String(url), init });
    if (calls.length === 1) return Response.json({ access_token: 'test-access' });
    assert.equal(init.headers.Authorization, 'Bearer test-access');
    if (calls.length === 2) return Response.json({ files: [] });
    if (calls.length === 3) return Response.json({ id: 'student-folder' });
    return Response.json({ id: 'document-file' });
  });
  const result = await uploadStudentDocumentToDrive(
    { id: 'student-id', first_name: 'Test', last_name: 'Student' },
    'document-id', 'test.pdf', 'application/pdf', new TextEncoder().encode('%PDF-test'),
  );
  assert.deepEqual(result, { fileId: 'document-file', folderId: 'student-folder' });
  assert.equal(calls[0].url, 'https://oauth2.googleapis.com/token');
  assert.equal(calls[0].init.body.get('grant_type'), 'refresh_token');
  assert.equal(calls[0].init.body.get('client_secret'), 'test-secret');
  assert.equal(calls[0].init.body.get('refresh_token'), 'test-refresh');
  assert.ok(new URL(calls[1].url).searchParams.get('q').includes("'root-folder' in parents"));
  assert.deepEqual(JSON.parse(calls[2].init.body).parents, ['root-folder']);
  assert.ok((await calls[3].init.body.text()).includes('"parents":["student-folder"]'));
});
test('partial OAuth configuration never falls back to service account credentials', async t => {
  let called = false;
  setup(t, { ...config, GOOGLE_DRIVE_REFRESH_TOKEN: undefined,
    GOOGLE_DRIVE_CLIENT_EMAIL: 'legacy@example.com', GOOGLE_DRIVE_PRIVATE_KEY: 'legacy' },
  async () => { called = true; throw new Error('unexpected network call'); });
  await assert.rejects(deleteDriveFile('file'), /OAuth sunucu yapılandırması eksik/);
  assert.equal(called, false);
});
test('revoked authorization prevents Drive mutations and does not log provider secrets', async t => {
  let calls = 0;
  const logs = [];
  const originalError = console.error;
  console.error = (...args) => logs.push(args);
  t.after(() => { console.error = originalError; });
  setup(t, config, async () => {
    calls++;
    return Response.json({ error: 'invalid_grant', error_description: 'test-secret' }, { status: 400 });
  });
  await assert.rejects(deleteDriveFile('file'), /OAuth yetkisi yenilenemedi/);
  assert.equal(calls, 1);
  assert.ok(!JSON.stringify(logs).includes('test-secret'));
});
test('a missing Drive copy makes deletion retry idempotent', async t => {
  let calls = 0;
  setup(t, config, async (url, init) => {
    if (++calls === 1) return Response.json({ access_token: 'test-access' });
    assert.equal(init.method, 'DELETE');
    assert.equal(init.headers.Authorization, 'Bearer test-access');
    return new Response(null, { status: 404 });
  });
  await deleteDriveFile('already-deleted');
  assert.equal(calls, 2);
});
