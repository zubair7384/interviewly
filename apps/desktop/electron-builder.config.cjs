// Packaging (milestone 17): Windows NSIS installer, macOS dmg + zip (the zip is what auto-update downloads),
// Electron fuses, and signing when certificates are present.
//
// Build-time variables (none are secrets except the signing ones, which stay in CI secrets):
//   INTERVIEWLY_BUILD_API_URL, INTERVIEWLY_BUILD_WEB_URL  baked into the app (package.json "interviewly" field)
//   INTERVIEWLY_BUILD_CHANNEL                            BETA (default) or STABLE
//   INTERVIEWLY_UPDATE_BASE                              https base URL of the download bucket
//   macOS signing:  CSC_LINK + CSC_KEY_PASSWORD (Developer ID Application .p12)
//   macOS notarising: APPLE_API_KEY + APPLE_API_KEY_ID + APPLE_API_ISSUER (App Store Connect API key)
//   Windows signing: AZURE_TENANT_ID + AZURE_CLIENT_ID + AZURE_CLIENT_SECRET with the Trusted Signing
//                    account below, or WIN_CSC_LINK + WIN_CSC_KEY_PASSWORD for a certificate file
// Without signing variables the build is unsigned (macOS gets an ad-hoc signature so it runs on Apple
// silicon) and is for internal testing only: Gatekeeper and SmartScreen will warn.
const pkg = require('./package.json');

const channel = process.env.INTERVIEWLY_BUILD_CHANNEL === 'STABLE' ? 'STABLE' : 'BETA';
const apiUrl = process.env.INTERVIEWLY_BUILD_API_URL || 'http://127.0.0.1:3000';
const webUrl = process.env.INTERVIEWLY_BUILD_WEB_URL || 'http://localhost:3001';
const updateBase = (process.env.INTERVIEWLY_UPDATE_BASE || 'https://downloads.invalid').replace(/\/$/, '');
const macSigned = Boolean(process.env.CSC_LINK || process.env.CSC_NAME);
const macNotarise = Boolean(process.env.APPLE_API_KEY && process.env.APPLE_API_KEY_ID && process.env.APPLE_API_ISSUER);
const winAzure = Boolean(process.env.AZURE_TENANT_ID && process.env.AZURE_CLIENT_ID && process.env.AZURE_CLIENT_SECRET);

if (process.env.CI && channel === 'STABLE' && !apiUrl.startsWith('https://')) throw new Error('Stable builds must point at an https API.');

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: 'app.interviewly.desktop',
  productName: 'Interviewly',
  copyright: 'Copyright © 2026 Interviewly',
  directories: { output: 'release', buildResources: 'build' },
  files: ['dist/**', 'package.json', '!**/*.map', '!**/*.d.ts', '!**/*.ts', '!**/tsconfig*.json'],
  asar: true,
  // Values the app reads at runtime instead of environment variables (src/main/build-config.ts).
  extraMetadata: { main: 'dist/main/main.js', interviewly: { apiUrl, webUrl, channel } },
  protocols: [{ name: 'Interviewly sign-in', schemes: ['interviewly'] }],
  electronFuses: {
    runAsNode: false,
    enableCookieEncryption: true,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    loadBrowserProcessSpecificV8Snapshot: false,
    grantFileProtocolExtraPrivileges: false,
  },
  // Each version gets its own folder; the API's update manifest decides who is offered which folder.
  publish: [{ provider: 'generic', url: `${updateBase}/${channel.toLowerCase()}/${pkg.version}/` }],
  mac: {
    target: [{ target: 'dmg', arch: ['arm64', 'x64'] }, { target: 'zip', arch: ['arm64', 'x64'] }],
    category: 'public.app-category.productivity',
    icon: 'build/icon.png',
    hardenedRuntime: macSigned,
    gatekeeperAssess: false,
    entitlements: 'build/entitlements.mac.plist',
    entitlementsInherit: 'build/entitlements.mac.plist',
    identity: macSigned ? undefined : '-',
    notarize: macNotarise,
    minimumSystemVersion: '12.0',
    extendInfo: {
      NSMicrophoneUsageDescription: 'Interviewly listens to your microphone during a session so it can tell your voice apart from the interviewer.',
      NSAudioCaptureUsageDescription: 'Interviewly listens to the interview audio during a session to suggest answers. Audio is never stored.',
    },
  },
  dmg: { sign: false },
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    icon: 'build/icon.png',
    ...(winAzure ? { azureSignOptions: {
      publisherName: process.env.WIN_PUBLISHER_NAME || 'Interviewly (Private) Limited',
      endpoint: process.env.AZURE_SIGNING_ENDPOINT || 'https://weu.codesigning.azure.net/',
      codeSigningAccountName: process.env.AZURE_SIGNING_ACCOUNT,
      certificateProfileName: process.env.AZURE_SIGNING_PROFILE,
    } } : {}),
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    differentialPackage: true,
    artifactName: 'Interviewly-Setup-${version}.${ext}',
    deleteAppDataOnUninstall: false,
  },
  artifactName: 'Interviewly-${version}-${arch}.${ext}',
};
