export function releaseVersion(version: string, candidate = '') {
  if (
    !/^\d+\.\d+\.\d+$/.test(version) ||
    version.split('.').some((part) => Number(part) > 65535 || String(Number(part)) !== part) ||
    version === '0.0.0'
  )
    throw new Error('Expected a numeric Chrome version such as 0.9.7.');
  if (!candidate) return version;
  if (!/^[1-9]\d*$/.test(candidate)) throw new Error('RC number must be a positive integer.');
  return `${version}-rc.${candidate}`;
}
