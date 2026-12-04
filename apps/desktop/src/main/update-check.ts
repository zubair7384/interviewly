// Release check against the API's update manifest (GET /v1/releases/latest). Electron-free so it can be tested.
// The API decides who is offered a release (staged rollout by install bucket) and the minimum supported
// version. The installer itself is downloaded and verified by electron-updater from the release's folder,
// which holds the latest.yml / latest-mac.yml files that electron-builder writes (sha512 of each file).

export type Channel = 'STABLE' | 'BETA';
export interface Manifest {
  latest: { version: string; url: string; sha256: string; notes?: string | null } | null;
  minSupported: string;
  mustUpdate: boolean;
}
export interface ReleaseDecision {
  /** Folder that holds the offered release and its latest.yml; null when nothing is offered. */
  feedUrl: string | null;
  version: string | null;
  notes: string | null;
  /** This version is below the minimum supported version: live sessions are refused until it updates. */
  required: boolean;
}

export function compareVersions(a: string, b: string) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] ?? 0) - (pb[i] ?? 0); if (d) return Math.sign(d); }
  return 0;
}

/** The folder of an installer URL: https://dl.example.com/beta/1.2.0/Interviewly-1.2.0.exe -> https://dl.example.com/beta/1.2.0/ */
export function feedFolder(installerUrl: string) {
  const u = new URL(installerUrl);
  if (u.protocol !== 'https:') throw new Error('Release URLs must use https.');
  u.pathname = u.pathname.replace(/[^/]*$/, '');
  u.search = ''; u.hash = '';
  return u.toString();
}

export function manifestUrl(apiUrl: string, q: { platform: 'WINDOWS' | 'MACOS'; arch: string; channel: Channel; version: string; installId: string }) {
  const p = new URLSearchParams({ platform: q.platform, arch: q.arch, channel: q.channel, version: q.version, installId: q.installId });
  return `${apiUrl}/v1/releases/latest?${p}`;
}

export function decide(m: Manifest, currentVersion: string): ReleaseDecision {
  const offered = m.latest && compareVersions(m.latest.version, currentVersion) > 0 ? m.latest : null;
  return {
    feedUrl: offered ? feedFolder(offered.url) : null,
    version: offered?.version ?? null,
    notes: offered?.notes ?? null,
    required: Boolean(m.mustUpdate) || compareVersions(currentVersion, m.minSupported || '0.0.0') < 0,
  };
}

export async function checkRelease(apiUrl: string, q: Parameters<typeof manifestUrl>[1], fetchFn: typeof fetch = fetch): Promise<ReleaseDecision> {
  const r = await fetchFn(manifestUrl(apiUrl, q), { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`Update check failed (${r.status}).`);
  return decide(await r.json() as Manifest, q.version);
}
