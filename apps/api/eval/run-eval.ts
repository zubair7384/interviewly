// Model bake-off harness (milestone 8). Calls providers directly (no database) and writes a Markdown report.
//
//   npx ts-node eval/run-eval.ts --routes gemini:gemini-3.5-flash-lite,anthropic:claude-haiku-5-5 --n 20 --out ../../docs/milestone-8/bakeoff.md
//
// Tasks: answers (time to first token, format, length, use of profile facts), classify (second-stage
// question detection on the holdout), resumes (fact extraction on 20 fictional resumes). Keys come from
// ANTHROPIC_API_KEY, OPENAI_API_KEY and GEMINI_API_KEY; the "fake" route needs none. Only fictional data
// is sent. Every run costs money on paid keys; keep --n small until the method is agreed.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AnthropicProvider } from '../src/ai/providers/anthropic';
import { FakeChatProvider } from '../src/ai/providers/fake';
import { OpenAiCompatibleProvider } from '../src/ai/providers/openai-compatible';
import type { ChatProvider, ChatRequest } from '../src/ai/providers/types';
import { CLASSIFY_PROMPT, Classification, RESUME_PROMPT, ResumeSummary, answerSystem, answerUser, parseJsonObject } from '../src/ai/prompts';
import { detectQuestion } from '../src/realtime/question-detector';
import { parseCsv } from '../test/helpers/csv';
import { resumeCases } from './resumes';

const arg = (name: string, def: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : def; };
const API_DIR = join(__dirname, '..', '..'); // dist-eval/eval -> apps/api
const ROOT = join(API_DIR, '..', '..');
const N = Number(arg('n', '20'));
const TASKS = arg('tasks', 'answers,classify,resumes').split(',');
const DELAY_MS = Number(arg('delay', '0')); // pause between calls, for free-tier rate limits

function provider(name: string): ChatProvider {
  if (name === 'fake') return new FakeChatProvider('fake', { firstTokenMs: 20 });
  if (name === 'anthropic') return new AnthropicProvider(need('ANTHROPIC_API_KEY'));
  if (name === 'openai') return new OpenAiCompatibleProvider('openai', process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1', need('OPENAI_API_KEY'));
  if (name === 'gemini') return new OpenAiCompatibleProvider('gemini', process.env.GEMINI_BASE_URL ?? 'https://generativelanguage.googleapis.com/v1beta/openai', need('GEMINI_API_KEY'));
  throw new Error(`Unknown provider ${name}`);
}
function need(k: string) { const v = process.env[k]; if (!v) throw new Error(`${k} is not set`); return v; }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const quantile = (xs: number[], q: number) => { if (!xs.length) return NaN; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

async function call(p: ChatProvider, req: ChatRequest) {
  const t0 = Date.now();
  let ttft: number | null = null, text = '', usage = { inputTokens: 0, cachedTokens: 0, outputTokens: 0 };
  for await (const c of p.stream(req)) {
    if (c.type === 'text') { if (ttft === null) ttft = Date.now() - t0; text += c.text; } else usage = c;
  }
  return { text, ttft: ttft ?? Date.now() - t0, total: Date.now() - t0, usage };
}

// ---------------------------------------------------------------- tasks
async function answers(p: ChatProvider, model: string) {
  const profile = JSON.parse(readFileSync(join(ROOT, 'poc', 'fixtures', 'profile.json'), 'utf8'));
  const resume = { name: profile.name, headline: profile.summary, yearsExperience: 5, skills: ['React', 'TypeScript', 'Next.js', 'web performance'], experience: [], projects: profile.stories.map((s: any) => ({ name: s.title, summary: s.star })), education: [] };
  const system = answerSystem({ resume, job: null, company: profile.job.company, role: profile.job.role, style: 'concise', language: 'en' });
  const rows = parseCsv(readFileSync(join(ROOT, 'docs', 'milestone-1', 'evaluation-set.csv'), 'utf8')).filter((r) => r.label === 'question');
  // Spread the sample across categories.
  const sample = rows.filter((_, i) => i % Math.max(1, Math.floor(rows.length / N)) === 0).slice(0, N);
  const res = [] as { id: string; ok: boolean; ttft: number; total: number; words: number; bullets: number; issues: string[]; usesProfile: boolean; out: number }[];
  const profileTerms = ['checkout', 'circuit breaker', 'retry queue', '4.8', '40%', 'bundle', 'dual writes', 'backfill', 'mentor', 'react', 'next.js', 'typescript'];
  for (const r of sample) {
    try {
      const c = await call(p, { model, system, messages: [{ role: 'user', content: answerUser(r.utterance, [], []) }], maxTokens: 600 });
      const lines = c.text.trim().split('\n').map((l) => l.trim()).filter(Boolean);
      const bullets = lines.filter((l) => l.startsWith('- ')).length;
      const words = c.text.split(/\s+/).filter(Boolean).length;
      const issues: string[] = [];
      if (!lines[0] || lines[0].startsWith('- ')) issues.push('no opening sentence');
      if (bullets < 2 || bullets > 4) issues.push(`${bullets} bullets`);
      if (words > 110) issues.push(`${words} words`);
      if (/\*\*|^#/m.test(c.text)) issues.push('markdown');
      if (/as an ai|language model/i.test(c.text)) issues.push('mentions AI');
      res.push({ id: r.id, ok: !issues.length, ttft: c.ttft, total: c.total, words, bullets, issues, usesProfile: profileTerms.some((t) => c.text.toLowerCase().includes(t)), out: c.usage.outputTokens });
    } catch (e) {
      res.push({ id: r.id, ok: false, ttft: NaN, total: NaN, words: 0, bullets: 0, issues: [`error: ${(e as Error).message.replace(/\s+/g, ' ').slice(0, 90)}`], usesProfile: false, out: 0 });
    }
    if (DELAY_MS) await sleep(DELAY_MS);
  }
  const ttfts = res.map((r) => r.ttft).filter((x) => !Number.isNaN(x));
  const resumeQs = res.filter((r) => /^Q(0(0[1-9]|1\d|20)|2[0-3]\d)$/.test(r.id)); // introduction and resume-specific rows
  return {
    summary: { n: res.length, formatOk: res.filter((r) => r.ok).length / res.length, ttftP50: quantile(ttfts, 0.5), ttftP95: quantile(ttfts, 0.95), totalP50: quantile(res.map((r) => r.total).filter((x) => !Number.isNaN(x)), 0.5), wordsP50: quantile(res.map((r) => r.words), 0.5), usesProfile: res.filter((r) => r.usesProfile).length / res.length, errors: res.filter((r) => r.issues.some((i) => i.startsWith('error'))).length, resumeQs: resumeQs.length },
    failures: res.filter((r) => !r.ok).slice(0, 8).map((r) => `${r.id}: ${r.issues.join(', ')}`),
  };
}

async function classify(p: ChatProvider, model: string) {
  const holdout = parseCsv(readFileSync(join(API_DIR, 'test', 'fixtures', 'detector-holdout.csv'), 'utf8'));
  let tp = 0, fn = 0, fp = 0, tn = 0, errors = 0;
  const lat: number[] = [];
  let ruleTp = 0, ruleFn = 0, ruleFp = 0, ruleTn = 0;
  for (const r of holdout) {
    const want = r.label === 'question';
    const rules = detectQuestion(r.utterance);
    let got = rules.isQuestion;
    if (!rules.isQuestion && rules.uncertain) {
      try {
        const c = await call(p, { model, system: CLASSIFY_PROMPT, json: true, maxTokens: 60, messages: [{ role: 'user', content: `Interviewer said: """${r.utterance}"""` }] });
        lat.push(c.total);
        got = parseJsonObject(c.text, Classification).isQuestion;
      } catch { errors++; got = false; }
      if (DELAY_MS) await sleep(DELAY_MS);
    }
    if (want && rules.isQuestion) ruleTp++; else if (want) ruleFn++; else if (rules.isQuestion) ruleFp++; else ruleTn++;
    if (want && got) tp++; else if (want) fn++; else if (got) fp++; else tn++;
  }
  return { n: holdout.length, rulesRecall: ruleTp / (ruleTp + ruleFn), rulesFalse: ruleFp / (ruleFp + ruleTn), recall: tp / (tp + fn), falseTriggers: fp / (fp + tn), classifierCalls: lat.length, latencyP50: quantile(lat, 0.5), errors };
}

async function resumes(p: ChatProvider, model: string) {
  const cases = resumeCases();
  const fields = { name: 0, companies: 0, roles: 0, skills: 0, institution: 0, numbers: 0 };
  const failures: string[] = [];
  let parsed = 0;
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9.%]+/g, ' ').trim();
  for (const c of cases) {
    try {
      const r = await call(p, { model, system: RESUME_PROMPT, json: true, maxTokens: 1500, messages: [{ role: 'user', content: `Resume:\n"""\n${c.text}\n"""` }] });
      const s = parseJsonObject(r.text, ResumeSummary);
      parsed++;
      const blob = norm(JSON.stringify(s));
      const ok = {
        name: norm(s.name) === norm(c.truth.name),
        companies: c.truth.companies.every((x) => s.experience.some((e) => norm(e.company) === norm(x))),
        roles: c.truth.roles.every((x) => s.experience.some((e) => norm(e.role) === norm(x))),
        skills: c.truth.skills.every((x) => s.skills.some((k) => norm(k) === norm(x))),
        institution: s.education.some((e) => norm(e.institution).includes(norm(c.truth.institution))),
        numbers: c.truth.numbers.every((n) => blob.includes(norm(n))),
      };
      for (const [k, v] of Object.entries(ok)) if (v) fields[k as keyof typeof fields]++;
      const bad = Object.entries(ok).filter(([, v]) => !v).map(([k]) => k);
      if (bad.length) failures.push(`${c.id}: ${bad.join(', ')}`);
    } catch (e) {
      failures.push(`${c.id}: ${(e as Error).message.replace(/\s+/g, ' ').replace(/[\[\]{}"]/g, '').slice(0, 90)}`);
    }
    if (DELAY_MS) await sleep(DELAY_MS);
  }
  const allCorrect = cases.length - failures.length;
  return { n: cases.length, parsed, allCorrect, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v / cases.length])), failures: failures.slice(0, 10) };
}

// ---------------------------------------------------------------- main
async function main() {
  const routes = arg('routes', 'fake:fake').split(',').map((r) => { const [prov, ...m] = r.split(':'); return { prov, model: m.join(':') }; });
  const d = new Date();
  const lines: string[] = [`# Model bake-off, ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, '', `Run from: ${arg('where', 'unspecified location')}. Sample size per task: answers ${N}, classify 40 holdout rows, resumes 20.`, ''];
  for (const { prov, model } of routes) {
    const p = provider(prov);
    lines.push(`## ${prov} / ${model}`, '');
    if (TASKS.includes('answers')) {
      const a = await answers(p, model);
      const s = a.summary;
      lines.push(`**Answers (${s.n})**: format correct ${pct(s.formatOk)}; first token p50 ${s.ttftP50} ms, p95 ${s.ttftP95} ms; full answer p50 ${s.totalP50} ms; median ${s.wordsP50} words; uses profile facts ${pct(s.usesProfile)}; errors ${s.errors}.`, '');
      if (a.failures.length) lines.push('Format problems:', ...a.failures.map((f) => `- ${f}`), '');
      console.log(prov, model, 'answers', JSON.stringify(s));
    }
    if (TASKS.includes('classify')) {
      const c = await classify(p, model);
      lines.push(`**Question detection on the holdout (${c.n})**: rules alone ${pct(c.rulesRecall)} recall, ${pct(c.rulesFalse)} false triggers; rules plus this classifier ${pct(c.recall)} recall, ${pct(c.falseTriggers)} false triggers; ${c.classifierCalls} classifier calls, p50 ${c.latencyP50} ms; errors ${c.errors}.`, '');
      console.log(prov, model, 'classify', JSON.stringify(c));
    }
    if (TASKS.includes('resumes')) {
      const r = await resumes(p, model);
      lines.push(`**Resume summaries (${r.n})**: ${r.allCorrect} of ${r.n} fully correct; valid JSON ${r.parsed}; per field: ${Object.entries(r.fields).map(([k, v]) => `${k} ${pct(v)}`).join(', ')}.`, '');
      if (r.failures.length) lines.push('Problems:', ...r.failures.map((f) => `- ${f}`), '');
      console.log(prov, model, 'resumes', JSON.stringify({ ...r, failures: r.failures.length }));
    }
  }
  const out = arg('out', '');
  if (out) { writeFileSync(out, lines.join('\n')); console.log(`report written to ${out}`); } else console.log(lines.join('\n'));
}

main().catch((e) => { console.error(e); process.exit(1); });
