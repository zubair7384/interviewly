import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { sha256 } from './crypto';

/** Append-only audit trail for security-relevant actions (threat model 8). */
@Injectable()
export class AuditService {
  constructor(private readonly db: PrismaService) {}
  async record(action: string, opts: { actorId?: string | null; targetType: string; targetId?: string | null; reason?: string; ip?: string; meta?: Record<string, unknown> }) {
    await this.db.auditLog.create({
      data: {
        action, actorId: opts.actorId ?? null, targetType: opts.targetType, targetId: opts.targetId ?? null,
        reason: opts.reason, ipHash: opts.ip ? sha256(opts.ip) : null, meta: (opts.meta ?? {}) as object,
      },
    });
  }
}
