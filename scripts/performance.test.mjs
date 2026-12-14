import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { connectionRefresh, joinAfterAuth } from '../lib/connection-refresh.ts';
import { createTransferTracker, incomingTransfers, transferKey } from '../lib/room-transfers.ts';
import { collectMetadata, createProgress } from '../lib/upload-metadata.ts';
import { readNoteImage as boundedImage } from '../lib/portable-note.ts';
import { fixtureConfig } from './performance-fixture.mjs';
import JSZip from 'jszip';
import { addArchiveFiles, addArchiveText, generateArchive, sanitizeArchivePath } from '../lib/archive.ts';
import { downloadFileFromUrl } from '../lib/download.ts';
import { parseJwtPayload, hasActiveSessionToken } from '../lib/jwt.ts';

const sender = '554a40bb-5145-437f-90e2-53402146343f';
const viewer = 'a854c055-79c5-4fac-8957-0819db9d15b9';
const batch = {id:'9f96d8b9-a006-4611-91e7-88d72396b4f3',count:2,presentation:'photos'};

test('small fast uploads never flash a hint, slow uploads and cancellations synchronize', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const sent = [], tracker = createTransferTracker();
  tracker.connect(transfers => sent.push(transfers));
  tracker.start(batch, 300)(true);
  t.mock.timers.tick(1000);
  assert.deepEqual(sent,[[]]);
  const cancel = tracker.start(batch, 300);
  t.mock.timers.tick(400);
  assert.deepEqual(sent.at(-1),[batch]);
  cancel();
  assert.deepEqual(sent.at(-1),[]);
  tracker.dispose();
});

test('large transfers survive a late channel join, reconnect and overlapping completions', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const sent = [], tracker = createTransferTracker();
  const done = tracker.start(batch, 2_000_000);
  tracker.connect(transfers => sent.push(transfers));
  assert.deepEqual(sent.at(-1),[batch]);
  tracker.connect(undefined);
  const second = {...batch,id:viewer};
  const cancel = tracker.start(second, 2_000_000);
  done(true);
  tracker.connect(transfers => sent.push(transfers));
  assert.deepEqual(sent.at(-1),[batch,second]);
  t.mock.timers.tick(1000);
  assert.deepEqual(sent.at(-1),[second]);
  cancel();
  assert.deepEqual(sent.at(-1),[]);
  const count = sent.length;
  tracker.start(batch, 200);
  tracker.dispose();
  t.mock.timers.tick(1000);
  assert.equal(sent.length,count);
});

test('room presence exposes only validated hints, matched to an entry by sender and transfer', () => {
  const hints = [{transfers:[{...batch,name:'hidden',url:'hidden'},null,{...batch,count:21}]},
    {transfers:[batch,{...batch,id:viewer,presentation:'other'}]}];
  const pending = incomingTransfers({[sender]:hints,[viewer]:hints,other:hints}, viewer, 'room');
  assert.equal(pending.length,1);
  assert.deepEqual(pending[0].incoming,batch);
  assert.equal(pending[0].meta,null);
  const saved = {kind:'file',id:'final',created_by_device_id:sender,meta:{items:[{transferId:batch.id}]}};
  assert.equal(transferKey(pending[0]),transferKey(saved));
  assert.notEqual(transferKey(pending[0]),transferKey({...saved,created_by_device_id:viewer}));
  assert.equal(transferKey(saved),transferKey({...saved,id:'placeholder-'+batch.id,meta:null}));
});

for (const [mode, expected] of [
  ['development', 'no-store, must-revalidate'],
  ['production', 'public, max-age=31536000, immutable'],
]) {
  test(`${mode} chunk and image caching prevents stale dev code while preserving production caching`, async () => {
    const source = await readFile(new URL('../next.config.js', import.meta.url), 'utf8');
    const module = { exports: {} };
    vm.runInNewContext(source, { module, process: { env: { NODE_ENV: mode } }, URL, Set });
    const rules = await module.exports.headers();
    const chunks = rules.find(rule => rule.source === '/_next/static/:path*');
    const images = rules.find(rule => rule.source.startsWith('/:all*'));
    for (const rule of [chunks, images]) {
      assert.ok(rule);
      assert.equal(rule.headers.find(header => header.key === 'Cache-Control')?.value, expected);
    }
  });
}

test('ZIP queue bounds concurrency, keeps duplicate filenames and reports all completions', async () => {
  const original = globalThis.fetch;
  let active = 0, peak = 0;
  const reports = [];
  globalThis.fetch = async () => {
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setTimeout(resolve, 5));
    active--;
    return new Response('file');
  };
  try {
    const zip = new JSZip();
    await addArchiveFiles(zip, Array.from({ length: 20 }, () => ({ url: 'https://fixture.invalid', name: 'report.pdf' })), { onProgress: (done, total) => reports.push([done, total]) });
    assert.equal(peak, 3);
    assert.equal(Object.keys(zip.files).length, 20);
    assert.deepEqual(reports.at(-1), [20, 20]);
    const loaded = await JSZip.loadAsync(await (await generateArchive(zip)).arrayBuffer());
    assert.equal(Object.keys(loaded.files).length, 20);
  } finally { globalThis.fetch = original; }
});

test('ZIP queue rejects HTTP errors and never presents them as files', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('missing', { status: 404 });
  try {
    const zip = new JSZip();
    await assert.rejects(addArchiveFiles(zip, [{ url: 'https://fixture.invalid', name: 'missing.txt' }]), /unavailable/);
    assert.equal(Object.keys(zip.files).length, 0);
  } finally { globalThis.fetch = original; }
});

test('cancelled archives do not fetch or generate a download', async () => {
  const controller = new AbortController();
  controller.abort();
  const zip = new JSZip();
  await assert.rejects(addArchiveFiles(zip, [{ url: 'https://fixture.invalid', name: 'x' }], { signal: controller.signal }), { name: 'AbortError' });
  await assert.rejects(generateArchive(zip, { signal: controller.signal }), { name: 'AbortError' });
});

test('archive byte budget stops oversized responses before download generation', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response('123456789');
  try {
    const zip = new JSZip();
    await assert.rejects(addArchiveFiles(zip, [{ url: 'https://fixture.invalid', name: 'large.txt' }], { maxBytes: 8 }), /browser limit/);
    assert.equal(Object.keys(zip.files).length, 0);
  } finally { globalThis.fetch = original; }
});

test('individual private downloads dispatch an attachment URL without buffering bytes', async () => {
  const original = { fetch: globalThis.fetch, window: globalThis.window, document: globalThis.document };
  const anchor = { click() {}, remove() {} };
  globalThis.window = { location: { href: 'https://woff.test/1234', origin: 'https://woff.test' } };
  globalThis.document = { createElement: () => anchor, body: { appendChild() {} } };
  globalThis.fetch = () => { throw new Error('Native download must not fetch a Blob'); };
  try {
    await downloadFileFromUrl('/api/files/space/object', 'বাংলা report.pdf');
    assert.equal(new URL(anchor.href).searchParams.get('download'), 'বাংলা report.pdf');
  } finally { Object.assign(globalThis, original); }
});

test('archive paths strip traversal segments and dangerous schemes are rejected', async () => {
  assert.equal(sanitizeArchivePath('../../etc/passwd'), 'etc/passwd');
  assert.equal(sanitizeArchivePath('C:\\..\\Windows\\system.ini'), 'Windows/system.ini');
  assert.equal(sanitizeArchivePath('../..'), 'file');
  const zip = new JSZip();
  addArchiveText(zip, '../notes/../../secret.txt', 'ok');
  assert.deepEqual(Object.keys(zip.files).filter((key) => !zip.files[key].dir), ['notes/secret.txt']);
  await assert.rejects(
    addArchiveFiles(zip, [{ url: 'javascript:alert(1)', name: 'bad.txt' }]),
    /unsupported/,
  );
  const originalWindow = globalThis.window;
  globalThis.window = { location: { href: 'https://woff.test/1234', origin: 'https://woff.test' } };
  try {
    await assert.rejects(
      downloadFileFromUrl('javascript:alert(1)', 'bad.txt'),
      /Unsupported download URL/,
    );
  } finally {
    globalThis.window = originalWindow;
  }
});

test('JWT helper decodes unpadded Base64URL payloads and validates expiry', () => {
  const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const futureExp = Math.floor(Date.now() / 1000) + 3600;
  const pastExp = Math.floor(Date.now() / 1000) - 60;
  const activeToken = `${encode({ alg: 'HS256' })}.${encode({ sub: 'u1', exp: futureExp })}.sig`;
  const expiredToken = `${encode({ alg: 'HS256' })}.${encode({ sub: 'u1', exp: pastExp })}.sig`;
  assert.equal(parseJwtPayload(activeToken)?.sub, 'u1');
  assert.equal(hasActiveSessionToken(activeToken), 'u1');
  assert.equal(hasActiveSessionToken(expiredToken), null);
  assert.equal(parseJwtPayload('not-a-jwt'), null);
});

test('subscription and replication readiness share one catch-up in either order', async () => {
  for (const first of ['subscribed', 'replicationReady']) {
    let calls = 0;
    const channel = connectionRefresh(() => calls++, 0);
    channel[first]();
    channel[first === 'subscribed' ? 'replicationReady' : 'subscribed']();
    await new Promise(resolve => setTimeout(resolve, 8));
    assert.equal(calls, 1);
    channel.reset();
    channel.subscribed();
    channel.reset();
    await new Promise(resolve => setTimeout(resolve, 8));
    assert.equal(calls, 1);
  }
});

test('late replication after a fallback still reconciles missing writes', async () => {
  let calls = 0;
  const channel = connectionRefresh(() => calls++, 0);
  channel.subscribed();
  channel.subscribed();
  await new Promise(resolve => setTimeout(resolve, 8));
  assert.equal(calls, 1);
  channel.replicationReady();
  assert.equal(calls, 2);
});

test('optional metadata is bounded and late decoder results cannot alter published items', async () => {
  const gate = Promise.withResolvers();
  const started = [], received = [];
  const close = collectMetadata(5, async index => {
    started.push(index);
    if (index === 0) throw new Error('unsupported');
    if (index === 1) return 'poster';
    return gate.promise;
  }, new AbortController().signal, (i, value) => received.push([i, value]));
  assert.deepEqual(started, [0, 1]);
  await close(1);
  gate.resolve('too late');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(started, [0, 1, 2, 3]);
  assert.deepEqual(received, [[1, 'poster']]);
});

test('cancelling a transfer suppresses pending metadata and further decodes', async () => {
  const controller = new AbortController();
  const started = [], received = [];
  const close = collectMetadata(8, async index => started.push(index), controller.signal, i => received.push(i));
  controller.abort();
  await close();
  assert.deepEqual(started, [0, 1]);
  assert.deepEqual(received, []);
});

test('only changed progress reaches mounted upload subscribers', () => {
  const source = createProgress(), seen = [];
  const detach = source.subscribe(() => seen.push(source.read()));
  for (const value of [0, 1, 1, 5, 5, 100]) source.set(value);
  detach();
  source.set(0);
  assert.deepEqual(seen, [1, 5, 100]);
});

test('simultaneous portable images cannot exceed one shared budget', async () => {
  let remaining = 5;
  const reserve = bytes => {
    if (bytes > remaining) throw new Error('shared limit');
    remaining -= bytes;
  };
  const jobs = [0, 1].map(() => boundedImage(new Response(new Uint8Array(3),
    { headers: { 'content-type': 'image/png' } }), remaining, reserve));
  const results = await Promise.allSettled(jobs);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.match(results.find(result => result.status === 'rejected').reason.message, /shared limit/);
  assert.equal(remaining, 2);
});

test('write fixtures require explicit local app, local database API and a fixture name', () => {
  const env = { PERFORMANCE_URL: 'http://localhost:3003/', NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321', WOFF_PERFORMANCE_FIXTURE: 'test-123456', SUPABASE_SERVICE_ROLE_KEY: 'test' };
  assert.equal(fixtureConfig(env).expected, 'test-123456@http://127.0.0.1:54321');
  for (const key of Object.keys(env)) assert.throws(() => fixtureConfig({ ...env, [key]: '' }));
  for (const key of ['PERFORMANCE_URL', 'NEXT_PUBLIC_SUPABASE_URL']) {
    assert.throws(() => fixtureConfig({ ...env, [key]: 'https://localhost.example.org' }));
  }
});

test('channel waits for a slow session and never subscribes after navigation', async () => {
  for (const cancel of [false, true]) {
    const auth = Promise.withResolvers();
    let joins = 0;
    const stop = joinAfterAuth(() => auth.promise, () => joins++, () => assert.fail('unexpected error'));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(joins, 0);
    if (cancel) stop();
    auth.resolve();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(joins, cancel ? 0 : 1);
    stop();
  }
});
