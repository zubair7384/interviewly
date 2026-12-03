// Resume and job description pipeline: store encrypted text, extract a structured summary with a model,
// split into passages, embed them for retrieval during interviews. Runs in-process with limited
// concurrency; milestone 9 moves it to a BullMQ worker once Redis is in place.
import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { decrypt, encrypt } from '../platform/crypto';
import { AiRouter } from '../ai/router';
import { JOB_PROMPT, JobSummary, RESUME_PROMPT, ResumeSummary, parseJsonObject } from '../ai/prompts';

export const MAX_DOCUMENT_CHARS = 40_000;

/** Splits text into passages of roughly `target` characters on paragraph, then sentence, boundaries. */
export function chunkText(text: string, target = 900): string[] {
  const paras = text.replace(/\r/g, '').split(/\n\s*\n|\n(?=\s*[-•*]\s)/).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  const push = () => { if (cur.trim()) out.push(cur.trim()); cur = ''; };
  for (const p of paras) {
    if (p.length > target * 1.5) {
      for (const s of p.split(/(?<=[.!?])\s+/)) { if (cur.length + s.length > target) push(); cur += `${s} `; }
      continue;
    }
    if (cur.length + p.length > target) push();
    cur += `${p}\n`;
  }
  push();
  return out;
}

/** Summaries are personal data: stored encrypted inside the JSON column. */
export const sealJson = (v: unknown, key: Buffer) => ({ v: 1, enc: encrypt(JSON.stringify(v), key).toString('base64') });
export function openJson<T>(v: unknown, key: Buffer): T | null {
  const o = v as { v?: number; enc?: string } | null;
  if (!o?.enc) return null;
  try { return JSON.parse(decrypt(Buffer.from(o.enc, 'base64'), key)) as T; } catch { return null; }
}

@Injectable()
export class DocumentsService implements OnApplicationShutdown {
  private readonly log = new Logger('Documents');
  private queue: string[] = [];
  private running = 0;
  private stopped = false;
  private idleWaiters: (() => void)[] = [];

  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig, private readonly db: PrismaService, private readonly ai: AiRouter) {}

  onApplicationShutdown() { this.stopped = true; }

  async create(userId: string, kind: 'RESUME' | 'JOB_DESCRIPTION', title: string, text: string) {
    const doc = await this.db.document.create({ data: { userId, kind, title, textEnc: new Uint8Array(encrypt(text, this.cfg.dataKey)), status: 'PROCESSING' } });
    this.enqueue(doc.id);
    return doc;
  }

  enqueue(id: string) { this.queue.push(id); this.pump(); }

  /** Resolves when the queue is empty (tests). */
  idle() { return this.running === 0 && !this.queue.length ? Promise.resolve() : new Promise<void>((r) => this.idleWaiters.push(r)); }

  private pump() {
    while (!this.stopped && this.running < 2 && this.queue.length) {
      const id = this.queue.shift()!;
      this.running++;
      void this.process(id).finally(() => {
        this.running--;
        this.pump();
        if (!this.running && !this.queue.length) { this.idleWaiters.forEach((r) => r()); this.idleWaiters = []; }
      });
    }
  }

  async process(id: string) {
    const doc = await this.db.document.findUnique({ where: { id } });
    if (!doc || doc.deletedAt || !doc.textEnc) return;
    const ctx = { userId: doc.userId };
    try {
      const text = decrypt(doc.textEnc, this.cfg.dataKey);
      const isResume = doc.kind === 'RESUME';
      const { value: summary } = await this.ai.complete('DOCUMENT_PARSE', 'FAST', {
        system: isResume ? RESUME_PROMPT : JOB_PROMPT, json: true, maxTokens: 1500,
        messages: [{ role: 'user', content: `${isResume ? 'Resume' : 'Job description'}:\n"""\n${text}\n"""` }],
      }, ctx, (t): unknown => (isResume ? parseJsonObject(t, ResumeSummary) : parseJsonObject(t, JobSummary)));

      const chunks = chunkText(text);
      const emb = chunks.length ? await this.ai.embed(chunks, ctx) : null;
      await this.db.$transaction(async (tx) => {
        await tx.documentChunk.deleteMany({ where: { documentId: id } });
        for (let i = 0; i < chunks.length; i++) {
          const chunkId = randomUUID();
          await tx.documentChunk.create({ data: { id: chunkId, documentId: id, ordinal: i, contentEnc: new Uint8Array(encrypt(chunks[i], this.cfg.dataKey)), tokenCount: Math.ceil(chunks[i].length / 4) } });
          const v = emb?.vectors[i];
          if (v) await tx.$executeRawUnsafe('UPDATE document_chunks SET embedding = $1::vector WHERE id = $2::uuid', `[${v.join(',')}]`, chunkId);
        }
        await tx.document.update({ where: { id }, data: { summary: sealJson(summary, this.cfg.dataKey), status: 'READY' } });
      });
    } catch (e) {
      this.log.warn(`document ${id} failed: ${(e as Error).message}`);
      await this.db.document.update({ where: { id }, data: { status: 'FAILED' } }).catch(() => undefined);
    }
  }

  /** Resume passages most similar to the question, for the answer prompt. Empty if embeddings are unavailable. */
  async relevantPassages(userId: string, documentIds: string[], question: string, k = 3): Promise<string[]> {
    if (!documentIds.length) return [];
    const emb = await this.ai.embed([question], { userId });
    if (!emb) return [];
    const rows = await this.db.$queryRawUnsafe<{ content_enc: Uint8Array }[]>(
      `SELECT c.content_enc FROM document_chunks c JOIN documents d ON d.id = c.document_id
       WHERE d.user_id = $1::uuid AND d.id = ANY($2::uuid[]) AND d.deleted_at IS NULL AND c.embedding IS NOT NULL
       ORDER BY c.embedding <=> $3::vector LIMIT $4`,
      userId, documentIds, `[${emb.vectors[0].join(',')}]`, k);
    return rows.map((r) => decrypt(r.content_enc, this.cfg.dataKey));
  }
}
