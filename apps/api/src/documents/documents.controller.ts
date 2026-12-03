import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { CreateDocumentRequest, ErrorCode } from '@interviewly/contracts';
import { AppError } from '../platform/errors';
import { ExtractError, extractText } from './extract';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { notFound, parse } from '../platform/errors';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard';
import { DocumentsService, openJson } from './documents.service';

const view = (d: { id: string; kind: string; title: string; status: string; createdAt: Date; updatedAt: Date; summary: unknown }, key: Buffer, withSummary = false) => ({
  id: d.id, kind: d.kind, title: d.title, status: d.status, createdAt: d.createdAt, updatedAt: d.updatedAt,
  ...(withSummary ? { summary: openJson(d.summary, key) } : {}),
});

/** Resumes and job descriptions, as pasted text or an uploaded PDF, Word or text file. */
@Controller('documents')
@UseGuards(AuthGuard)
export class DocumentsController {
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig, private readonly db: PrismaService, private readonly docs: DocumentsService) {}

  @Post()
  @HttpCode(202)
  async create(@CurrentUser() u: AuthUser, @Body() body: unknown) {
    const d = parse(CreateDocumentRequest, body);
    return view(await this.docs.create(u.id, d.kind, d.title, d.text), this.cfg.dataKey);
  }

  /** Multipart upload with one file field. `kind` and `title` are query parameters. */
  @Post('upload')
  @HttpCode(202)
  async upload(@CurrentUser() u: AuthUser, @Req() req: FastifyRequest, @Query('kind') kind?: string, @Query('title') title?: string) {
    if (!req.isMultipart()) throw new AppError(415, ErrorCode.VALIDATION, 'Send the file as multipart/form-data.');
    const file = await req.file();
    if (!file) throw new AppError(422, ErrorCode.VALIDATION, 'No file was attached.');
    const buf = await file.toBuffer().catch(() => { throw new AppError(422, ErrorCode.VALIDATION, 'The file is larger than 5 MB.'); });
    if (file.file.truncated) throw new AppError(422, ErrorCode.VALIDATION, 'The file is larger than 5 MB.');
    let text: string;
    try { ({ text } = await extractText(buf)); } catch (e) {
      if (e instanceof ExtractError) throw new AppError(e.status, ErrorCode.VALIDATION, e.message);
      throw e;
    }
    const name = (title || file.filename || 'Resume').replace(/\.(pdf|docx|txt|md)$/i, '').slice(0, 120);
    const d = parse(CreateDocumentRequest, { kind: kind ?? 'RESUME', title: name, text });
    return view(await this.docs.create(u.id, d.kind, d.title, d.text), this.cfg.dataKey);
  }

  @Get()
  async list(@CurrentUser() u: AuthUser) {
    const rows = await this.db.document.findMany({ where: { userId: u.id, deletedAt: null }, orderBy: { createdAt: 'desc' } });
    return { items: rows.map((r) => view(r, this.cfg.dataKey)) };
  }

  @Get(':id')
  async get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return view(await this.own(u, id), this.cfg.dataKey, true);
  }

  @Post(':id/reprocess')
  @HttpCode(202)
  async reprocess(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const d = await this.own(u, id);
    await this.db.document.update({ where: { id }, data: { status: 'PROCESSING' } });
    this.docs.enqueue(d.id);
    return { id, status: 'PROCESSING' };
  }

  /** Deletes the text and passages now; the row is kept (without content) so past sessions still resolve. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.own(u, id);
    await this.db.$transaction([
      this.db.documentChunk.deleteMany({ where: { documentId: id } }),
      this.db.document.update({ where: { id }, data: { deletedAt: new Date(), textEnc: null, summary: undefined, storageKey: null } }),
    ]);
  }

  private async own(u: AuthUser, id: string) {
    const d = await this.db.document.findUnique({ where: { id } });
    if (!d || d.userId !== u.id || d.deletedAt) throw notFound('Document');
    return d;
  }
}
