export const releasesApi = 'https://api.github.com/repos/sihuangtech/sk-research-agent/releases';
export const releasesPage = 'https://github.com/sihuangtech/sk-research-agent/releases';
export function validateFeed(value?: string) {
  if (value !== releasesApi) throw new Error('Invalid Second Moon release endpoint');
  return value;
}
type Release = {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  assets: { name: string; state: string }[];
};
const version = (s: string) =>
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(s)?.slice(1).map(Number);
function compare(a: number[], b: number[]) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}
export function latestCompatible(records: Release[], installed: string, os: string, arch: string) {
  const current = version(installed);
  if (!current) throw new Error('Invalid installed version');
  const architecture: Record<string, RegExp> = {
    arm64: /(?:^|[_-])(?:aarch64|arm64)(?:[_.-]|$)/i,
    x64: /(?:^|[_-])(?:x86_64|x64|amd64)(?:[_.-]|$)/i,
  };
  const ext = os === 'darwin' ? /\.dmg$/i : os === 'win32' ? /-setup\.exe$/i : null;
  let best = current;
  for (const release of records) {
    const next = version(release.tag_name);
    if (!next || release.draft || release.prerelease || compare(next, best) <= 0) continue;
    if (
      release.assets.some(
        (a) => a.state === 'uploaded' && ext?.test(a.name) && architecture[arch]?.test(a.name),
      )
    )
      best = next;
  }
  return best === current ? null : best.join('.');
}
