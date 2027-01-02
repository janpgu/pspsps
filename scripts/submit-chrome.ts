import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const item = 'iihdpefjbajeenmkgdnaaodkkbcogllk';

type StoreStatus = {
  publishedItemRevisionStatus?: { distributionChannels?: { crxVersion: string }[] };
  submittedItemRevisionStatus?: { state: string };
  lastAsyncUploadState?: string;
  takenDown?: boolean;
  warned?: boolean;
};

function checkStatus(status: StoreStatus) {
  const submitted = status.submittedItemRevisionStatus;
  if (status.takenDown || status.warned)
    throw new Error('Review the policy notice in the Chrome Web Store Developer Dashboard.');
  if (submitted && !['CANCELLED', 'REJECTED'].includes(submitted.state))
    throw new Error(`Existing submission (${submitted.state}). Check the Developer Dashboard.`);
  const versions = status.publishedItemRevisionStatus?.distributionChannels?.map(
    (channel) => channel.crxVersion,
  );
  if (!versions?.length) throw new Error('No published Chrome version found.');
  return versions;
}

export async function submitChrome(
  publisher: string,
  token: string,
  version: string,
  zip: Buffer<ArrayBuffer>,
  checkOnly: boolean,
  request = fetch,
) {
  const path = `/v2/publishers/${publisher}/items/${item}`;
  async function api(endpoint: string, body?: string | Buffer<ArrayBuffer>) {
    const headers = new Headers({ Authorization: `Bearer ${token}` });
    if (body)
      headers.set(
        'Content-Type',
        typeof body === 'string' ? 'application/json' : 'application/zip',
      );
    const response = await request(`https://chromewebstore.googleapis.com${endpoint}`, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      headers,
      body,
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      const error = await response.text();
      throw new Error(
        `Chrome Web Store ${endpoint.split(':').pop()} failed (${response.status}): ${error}`,
      );
    }
    return response.json();
  }

  const status: StoreStatus = await api(`${path}:fetchStatus`);
  const versions = checkStatus(status);
  console.log(`Chrome Web Store: ${versions.join(', ')}. GitHub release: ${version}.`);
  if (checkOnly) return 'Verified access. No upload or submission requested.';
  if (status.lastAsyncUploadState === 'IN_PROGRESS')
    throw new Error('Another upload is in progress.');
  if (versions.some((current) => current.localeCompare(version, 'en', { numeric: true }) >= 0))
    throw new Error('The release must be newer than the published Chrome version.');

  const upload = await api(`/upload${path}:upload`, zip);
  let state = upload.uploadState;
  if (state === 'SUCCEEDED' && upload.crxVersion !== version)
    throw new Error('Uploaded Chrome version does not match the release.');
  for (let attempt = 0; state === 'IN_PROGRESS' && attempt < 24; attempt++) {
    await delay(5000);
    const progress: StoreStatus = await api(`${path}:fetchStatus`);
    checkStatus(progress);
    state = progress.lastAsyncUploadState;
  }
  if (state !== 'SUCCEEDED') throw new Error(`Chrome upload did not complete (${state}).`);

  const result = await api(
    `${path}:publish`,
    JSON.stringify({ publishType: 'DEFAULT_PUBLISH', blockOnWarnings: true }),
  );
  if (!['PENDING_REVIEW', 'PUBLISHED'].includes(result.state))
    throw new Error(`Unexpected Chrome submission state: ${result.state}`);
  return `Chrome Web Store ${version}: ${result.state}`;
}

if (import.meta.main) {
  const { CWS_PUBLISHER_ID, CWS_TOKEN, TAG, CHECK_ONLY } = process.env;
  if (!CWS_PUBLISHER_ID || !CWS_TOKEN || !TAG || !['true', 'false'].includes(CHECK_ONLY ?? ''))
    throw new Error('Missing publishing configuration.');
  const version = TAG.slice(1);
  const zip = readFileSync(`pspsps-${version}-chrome.zip`);
  console.log(await submitChrome(CWS_PUBLISHER_ID, CWS_TOKEN, version, zip, CHECK_ONLY === 'true'));
}
