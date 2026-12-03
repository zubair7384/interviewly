import { Controller, Get, HttpCode } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from './prisma.service';

@SkipThrottle()
@Controller()
export class HealthController {
  constructor(private readonly db: PrismaService) {}

  @Get('health')
  health() { return { ok: true }; }

  @Get('ready')
  @HttpCode(200)
  async ready() {
    await this.db.$queryRaw`SELECT 1`;
    return { ok: true, database: 'up' };
  }
}
