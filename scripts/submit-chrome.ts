import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { writeReport } from './release-report.ts';
import { releaseVersion } from './release-version.ts';

const item = 'iihdpefjbajeenmkgdnaaodkkbcogllk';
const modes = ['Dry run', 'Upload only', 'Submit for review', 'Submit and publish'] as const;
export type Mode = (typeof modes)[number];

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
  mode: Mode,
  request = fetch,
  report?: (live: string) => void,
) {
  if (!modes.includes(mode)) throw new Error('Choose a Chrome Web Store action.');
  releaseVersion(version);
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
  for (const live of new Set(versions)) report?.(live);
  if (mode === 'Dry run') return 'Verified access. No upload or submission requested.';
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
  if (mode === 'Upload only')
    return `Uploaded ${version} as a draft. Review the listing and submit in the Developer Dashboard.`;

  const staged = mode === 'Submit for review';
  const result = await api(
    `${path}:publish`,
    JSON.stringify({
      publishType: staged ? 'STAGED_PUBLISH' : 'DEFAULT_PUBLISH',
      blockOnWarnings: true,
    }),
  );
  if (!['PENDING_REVIEW', staged ? 'STAGED' : 'PUBLISHED'].includes(result.state))
    throw new Error(`Unexpected Chrome submission state: ${result.state}`);
  return `Chrome Web Store ${version}: ${result.state}`;
}

if (import.meta.main) {
  const { CWS_PUBLISHER_ID, CWS_TOKEN, TAG, MODE } = process.env;
  const mode = modes.find((value) => value === MODE);
  if (!CWS_PUBLISHER_ID || !CWS_TOKEN || !TAG?.startsWith('v') || !mode)
    throw new Error('Missing publishing configuration.');
  const version = releaseVersion(TAG.slice(1));
  const path = `pspsps-${version}-chrome.zip`;
  console.log(
    await submitChrome(
      CWS_PUBLISHER_ID,
      CWS_TOKEN,
      version,
      readFileSync(path),
      mode,
      fetch,
      (live) => writeReport(path, `v${live}`, 'the published Chrome version'),
    ),
  );
}
