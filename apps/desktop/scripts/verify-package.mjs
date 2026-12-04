// Checks a packaged build before it is shared (milestone 17 release checklist):
// - Electron fuses are set as electron-builder.config.cjs asks (no RunAsNode, no NODE_OPTIONS or inspect
//   flags, cookie encryption, asar integrity, app loaded only from the asar, no extra file:// privileges);
// - the asar holds only compiled code: no TypeScript sources, source maps, .env files or keys;
// - the API and web URLs and the update channel are baked in;
// - optionally (--smoke) the packaged app passes the smoke test.
//
//   node scripts/verify-package.mjs [path/to/Interviewly.app | path/to/Interviewly.exe] [--smoke] [--expect-api https://...]
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { FuseState, FuseV1Options, getCurrentFuseWire } from '@electron/fuses';
import asar from '@electron/asar';

const args = process.argv.slice(2);
const flag = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const release = path.resolve('release');
let app = args.find((a) => !a.startsWith('--') && a !== flag('--expect-api'));
if (!app) {
  const dir = readdirSync(release).find((d) => d.startsWith('mac') || d.startsWith('win'));
  if (!dir) { console.error('No packaged app in release/. Run npm run package:mac or package:win first.'); process.exit(2); }
  app = dir.startsWith('mac') ? path.join(release, dir, 'Interviewly.app') : path.join(release, dir, 'Interviewly.exe');
}
const isMac = app.endsWith('.app');
const binary = isMac ? path.join(app, 'Contents', 'MacOS', 'Interviewly') : app;
const asarPath = isMac ? path.join(app, 'Contents', 'Resources', 'app.asar') : path.join(path.dirname(app), 'resources', 'app.asar');
if (!existsSync(binary) || !existsSync(asarPath)) { console.error(`Not a packaged app: ${app}`); process.exit(2); }

const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}`); if (!ok) failures.push(what); };

// 1. Fuses.
const wire = await getCurrentFuseWire(binary);
const want = {
  [FuseV1Options.RunAsNode]: FuseState.DISABLE,
  [FuseV1Options.EnableCookieEncryption]: FuseState.ENABLE,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: FuseState.DISABLE,
  [FuseV1Options.EnableNodeCliInspectArguments]: FuseState.DISABLE,
  [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: FuseState.ENABLE,
  [FuseV1Options.OnlyLoadAppFromAsar]: FuseState.ENABLE,
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: FuseState.DISABLE,
};
for (const [k, v] of Object.entries(want)) check(wire[k] === v, `fuse ${FuseV1Options[k]} is ${v === FuseState.ENABLE ? 'on' : 'off'}`);

// 2. Asar contents.
const files = asar.listPackage(asarPath, { isPack: false });
const bad = files.filter((f) => /\.(ts|map)$/.test(f) && !f.endsWith('.d.ts') || /(^|\/)\.env/.test(f) || /\.(pem|p12|key)$/.test(f));
check(bad.length === 0, `asar has no sources, maps, .env files or keys${bad.length ? `: ${bad.slice(0, 5).join(', ')}` : ''}`);
check(files.includes('/dist/main/main.js') || files.includes(`${path.sep}dist${path.sep}main${path.sep}main.js`), 'asar has the main process');

// 3. Baked configuration.
const pkg = JSON.parse(asar.extractFile(asarPath, 'package.json').toString('utf8'));
check(Boolean(pkg.interviewly?.apiUrl && pkg.interviewly?.webUrl && pkg.interviewly?.channel), `baked config: ${JSON.stringify(pkg.interviewly)}`);
const expectApi = flag('--expect-api');
if (expectApi) check(pkg.interviewly?.apiUrl === expectApi, `API URL is ${expectApi}`);

// 4. Signature (macOS): reports what is there; a missing Developer ID is a warning for internal builds.
if (isMac && process.platform === 'darwin') {
  const info = spawnSync('codesign', ['-dv', '--verbose=2', app], { encoding: 'utf8' }).stderr;
  const authority = /Authority=Developer ID Application/.test(info);
  console.log(`${authority ? 'ok  ' : 'warn'}  signature: ${authority ? 'Developer ID' : 'ad-hoc (internal testing only; Gatekeeper will block it on other Macs)'}`);
  try { execFileSync('codesign', ['--verify', '--deep', '--strict', app]); check(true, 'signature is valid'); } catch { check(false, 'signature is valid'); }
}

// 5. Packaged smoke test.
if (args.includes('--smoke')) {
  const r = spawnSync(binary, ['--smoke'], { encoding: 'utf8', timeout: 60_000 });
  const line = (r.stdout ?? '').split('\n').find((l) => l.startsWith('{"smoke"'));
  check(Boolean(line?.includes('"smoke":"pass"')), `packaged smoke test${line ? `: ${line.slice(0, 160)}` : ` (exit ${r.status})`}`);
}

console.log(failures.length ? `\n${failures.length} check(s) failed.` : '\nAll checks passed.');
process.exit(failures.length ? 1 : 0);
