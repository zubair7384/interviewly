// Desktop update manifest (plan section 11: staged rollout and a forced minimum version). Each install sends
// a random install id; hashing it puts the install in a stable bucket from 0 to 99, so a release at 20%
// reaches the same fifth of installs on every check.
import { Controller, Get, Module, Query } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../platform/prisma.service';
import { FlagsService } from '../flags/flags.service';

export const compareVersions = (a: string, b: string) => {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] ?? 0) - (pb[i] ?? 0); if (d) return Math.sign(d); }
  return 0;
};
export const bucket = (installId: string) => createHash('sha256').update(installId).digest().readUInt16BE(0) % 100;

@Controller()
export class ReleasesController {
  constructor(private readonly db: PrismaService, private readonly flags: FlagsService) {}

  @Get('releases/latest')
  async latest(@Query('platform') platform = 'WINDOWS', @Query('arch') arch = 'x64', @Query('channel') channel = 'STABLE', @Query('version') version = '0.0.0', @Query('installId') installId = '') {
    const p = platform === 'MACOS' ? 'MACOS' : 'WINDOWS', c = channel === 'BETA' ? 'BETA' : 'STABLE';
    const rows = (await this.db.appRelease.findMany({ where: { platform: p, arch, channel: c } })).sort((x, y) => compareVersions(y.version, x.version));
    const b = installId ? bucket(installId) : 99;
    const offered = rows.find((r) => r.rolloutPercent > b);
    const minSupported = rows[0]?.minSupported ?? '0.0.0';
    const v = /^\d+\.\d+\.\d+$/.test(version) ? version : '0.0.0';
    return {
      latest: offered && compareVersions(offered.version, v) > 0 ? { version: offered.version, url: offered.url, sha256: offered.sha256, notes: offered.notes } : null,
      minSupported,
      mustUpdate: compareVersions(v, minSupported) < 0,
    };
  }

  /** Public notices for the web app and desktop app (the notice.banner flag). */
  @Get('status')
  async status() { return { notice: (await this.flags.get('notice.banner')) || null }; }
}

@Module({ controllers: [ReleasesController] })
export class ReleasesModule {}
