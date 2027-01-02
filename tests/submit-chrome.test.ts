import { expect, it, vi } from 'vitest';
import { submitChrome, type Mode } from '../scripts/submit-chrome';

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn().mockResolvedValue(undefined) }));

const current = {
  publishedItemRevisionStatus: { distributionChannels: [{ crxVersion: '0.9.6' }] },
};
const zip = Buffer.from('package');
const uploaded = { uploadState: 'SUCCEEDED', crxVersion: '0.9.10' };
const pending = { state: 'PENDING_REVIEW' };
const url = 'https://chromewebstore.googleapis.com';
const path = '/v2/publishers/publisher/items/iihdpefjbajeenmkgdnaaodkkbcogllk';

function store(...replies: unknown[]) {
  const request = vi.fn<typeof fetch>(async () => {
    if (!replies.length) throw new Error('Unexpected request');
    const reply = replies.shift();
    return reply instanceof Response ? reply : Response.json(reply);
  });
  const run = (mode: Mode = 'Submit and publish', version = '0.9.10') =>
    submitChrome('publisher', 'token', version, zip, mode, request);
  return { request, run };
}

it('only reads store status in check mode', async () => {
  const { request, run } = store(current);
  await expect(run('Dry run')).resolves.toContain('No upload');
  expect(request).toHaveBeenCalledExactlyOnceWith(
    url + path + ':fetchStatus',
    expect.objectContaining({ method: 'GET', redirect: 'error' }),
  );
});

it('uploads the release ZIP and requests publication after review', async () => {
  const { request, run } = store(current, uploaded, pending);
  await expect(run()).resolves.toContain('PENDING_REVIEW');
  expect(request).toHaveBeenNthCalledWith(
    2,
    url + '/upload' + path + ':upload',
    expect.objectContaining({ method: 'POST', body: zip }),
  );
  expect(request).toHaveBeenNthCalledWith(
    3,
    url + path + ':publish',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ publishType: 'DEFAULT_PUBLISH', blockOnWarnings: true }),
    }),
  );
});

it('waits for asynchronous uploads before submitting', async () => {
  const { request, run } = store(
    current,
    { uploadState: 'IN_PROGRESS' },
    { ...current, lastAsyncUploadState: 'IN_PROGRESS' },
    { ...current, lastAsyncUploadState: 'SUCCEEDED' },
    pending,
  );
  await expect(run()).resolves.toContain('PENDING_REVIEW');
  expect(request).toHaveBeenCalledTimes(5);
});

it('stops when Google reports an asynchronous failure', async () => {
  const { request, run } = store(
    current,
    { uploadState: 'IN_PROGRESS' },
    { ...current, lastAsyncUploadState: 'FAILED' },
  );
  await expect(run()).rejects.toThrow('FAILED');
  expect(request).toHaveBeenCalledTimes(3);
});

it.each(['0.9.5', '0.9.6'])('refuses stale version %s', async (version) => {
  const { request, run } = store(current);
  await expect(run('Submit and publish', version)).rejects.toThrow('newer');
  expect(request).toHaveBeenCalledTimes(1);
});

it.each([
  { submittedItemRevisionStatus: pending },
  { submittedItemRevisionStatus: { state: 'STAGED' } },
  { lastAsyncUploadState: 'IN_PROGRESS' },
  { warned: true },
  { takenDown: true },
  { publishedItemRevisionStatus: undefined },
])('leaves the store untouched when blocked by %j', async (status) => {
  const { request, run } = store({ ...current, ...status });
  await expect(run()).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
});

it.each([
  { uploadState: 'FAILED' },
  { uploadState: 'SUCCEEDED', crxVersion: '0.9.7' },
  new Response('Upload denied', { status: 403 }),
])('never submits after an invalid upload (%#)', async (reply) => {
  const { request, run } = store(current, reply);
  await expect(run()).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(2);
});

it('reports submission warnings without retrying publication', async () => {
  const { request, run } = store(
    current,
    uploaded,
    new Response('Validation warning', { status: 400 }),
  );
  await expect(run()).rejects.toThrow('Validation warning');
  expect(request).toHaveBeenCalledTimes(3);
});

it('leaves an upload in the dashboard without requesting review', async () => {
  const { request, run } = store(current, uploaded);
  await expect(run('Upload only')).resolves.toContain('draft');
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1]?.[0]).toBe(url + '/upload' + path + ':upload');
});

it.each(['PENDING_REVIEW', 'STAGED'])('requests deferred publishing (%s)', async (state) => {
  const { request, run } = store(current, uploaded, { state });
  await expect(run('Submit for review')).resolves.toContain(state);
  expect(request).toHaveBeenNthCalledWith(
    3,
    url + path + ':publish',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ publishType: 'STAGED_PUBLISH', blockOnWarnings: true }),
    }),
  );
});

it('does not treat immediate publication as successful staging', async () => {
  const { run } = store(current, uploaded, { state: 'PUBLISHED' });
  await expect(run('Submit for review')).rejects.toThrow('Unexpected');
});

it('rejects unknown modes and candidate versions before contacting Google', async () => {
  const { request, run } = store();
  await expect(run('unknown' as Mode)).rejects.toThrow('action');
  await expect(run('Upload only', '0.9.10-rc.1')).rejects.toThrow('numeric');
  expect(request).not.toHaveBeenCalled();
});

it('reports the live version before uploading, including in dry runs', async () => {
  const { request } = store(current);
  const report = vi.fn();
  await submitChrome('publisher', 'token', '0.9.10', zip, 'Dry run', request, report);
  expect(report).toHaveBeenCalledExactlyOnceWith('0.9.6');
  expect(request).toHaveBeenCalledTimes(1);
});
