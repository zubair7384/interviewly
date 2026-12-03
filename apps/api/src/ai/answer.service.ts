// Builds the context for live answers and streams them through the router. Milestone 9 connects this to
// the real-time session (answer.request, automatic answers, cancel, limits).
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import { PrismaService } from '../platform/prisma.service';
import { decrypt } from '../platform/crypto';
import { DocumentsService, openJson } from '../documents/documents.service';
import { AiRouter, type RoutedChunk } from './router';
import { CLASSIFY_PROMPT, Classification, answerSystem, answerUser, parseJsonObject, type AnswerContext, type JobSummary, type ResumeSummary } from './prompts';
import type { QuestionType } from '../realtime/question-detector';

/** Question types that go to the strong tier when the plan allows it (plan gating arrives in milestone 11). */
const STRONG_TYPES = new Set<QuestionType>(['coding', 'system_design']);

@Injectable()
export class AnswerService {
  constructor(@Inject(APP_CONFIG) private readonly cfg: AppConfig, private readonly db: PrismaService, private readonly ai: AiRouter, private readonly docs: DocumentsService) {}

  /** Session-stable context: profile and job summaries, style and the candidate's own instructions. */
  async context(sessionId: string): Promise<{ system: string; userId: string; documentIds: string[] }> {
    const s = await this.db.interviewSession.findUniqueOrThrow({
      where: { id: sessionId },
      include: { resume: true, job: true, user: { include: { settings: true } } },
    });
    const key = this.cfg.dataKey;
    const settings = s.user.settings;
    const ctx: AnswerContext = {
      resume: s.resume && !s.resume.deletedAt ? openJson<ResumeSummary>(s.resume.summary, key) : null,
      job: s.job && !s.job.deletedAt ? openJson<JobSummary>(s.job.summary, key) : null,
      company: s.company, role: s.role,
      style: (['concise', 'detailed', 'star'].includes(settings?.answerStyle ?? '') ? settings!.answerStyle : 'concise') as AnswerContext['style'],
      language: s.language,
      customInstructions: settings?.customInstructionsEnc ? decrypt(settings.customInstructionsEnc, key) : null,
    };
    const documentIds = [s.resume, s.job].filter((d) => d && !d.deletedAt).map((d) => d!.id);
    return { system: answerSystem(ctx), userId: s.userId, documentIds };
  }

  async *stream(opts: {
    sessionId: string; question: string; type: QuestionType; recent: { speaker: string; text: string }[];
    style?: 'shorter' | 'longer' | 'star'; allowStrong?: boolean; signal?: AbortSignal;
    cached?: { system: string; userId: string; documentIds: string[] };
  }): AsyncIterable<RoutedChunk & { tier?: 'FAST' | 'STRONG' }> {
    const ctx = opts.cached ?? (await this.context(opts.sessionId));
    const passages = await this.docs.relevantPassages(ctx.userId, ctx.documentIds, opts.question).catch(() => []);
    const tier = opts.allowStrong && STRONG_TYPES.has(opts.type) ? 'STRONG' : 'FAST';
    for await (const c of this.ai.stream('ANSWER', tier, {
      system: ctx.system,
      messages: [{ role: 'user', content: answerUser(opts.question, opts.recent.slice(-6), passages, opts.style) }],
      signal: opts.signal,
    }, { userId: ctx.userId, sessionId: opts.sessionId })) yield c.type === 'start' ? { ...c, tier } : c;
  }

  /** Second-stage question check for utterances the rules could not decide. Fails closed (not a question). */
  async classify(text: string, ctx: { userId?: string; sessionId?: string } = {}): Promise<{ isQuestion: boolean; type: QuestionType }> {
    try {
      const { value } = await this.ai.complete('QUESTION_CLASSIFY', 'FAST', {
        system: CLASSIFY_PROMPT, json: true, maxTokens: 60, signal: AbortSignal.timeout(2500),
        messages: [{ role: 'user', content: `Interviewer said: """${text.slice(0, 1000)}"""` }],
      }, ctx, (t) => parseJsonObject(t, Classification));
      return value;
    } catch {
      return { isQuestion: false, type: 'other' };
    }
  }
}
