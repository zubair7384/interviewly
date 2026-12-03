// Model bake-off: time to first token and total time over interview questions, per candidate model.
// Candidates come from LLM_BENCH in .env, separated by ";" as name|baseUrl|model|API_KEY_ENV_NAME, e.g.
//   LLM_BENCH=luna|https://api.openai.com/v1|gpt-6-luna|OPENAI_API_KEY;flash-lite|https://generativelanguage.googleapis.com/v1beta/openai|gemini-2.5-flash-lite|GEMINI_API_KEY
// Without LLM_BENCH it runs the fake model, so the harness itself can be checked offline.
// Run it from the network you care about (milestone 4: from Pakistan through the EU relay region).
import { readFileSync } from 'node:fs';
import { config } from '../relay/config.ts';
import { FakeLlm, OpenAICompatibleLlm, type LlmProvider } from '../relay/llm.ts';
import { answerMessages, type Profile } from '../relay/prompt.ts';
import { loadRows } from './detect.ts';

const runs = Number(process.env.BENCH_QUESTIONS ?? 20);
const profile: Profile = JSON.parse(readFileSync(config.profilePath, 'utf8'));

function candidates(): LlmProvider[] {
  const spec = process.env.LLM_BENCH;
  if (!spec) return [new FakeLlm(config.llm.fakeTtftMs, config.llm.fakeTokenMs)];
  return spec.split(';').filter(Boolean).map((c) => {
    const [name, baseUrl, model, keyEnv] = c.split('|');
    const p = new OpenAICompatibleLlm(baseUrl, process.env[keyEnv] ?? '', model);
    p.name = name;
    return p;
  });
}

const pctl = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : NaN; };

const questions = loadRows().filter((r) => r.label === 'question').filter((_, i) => i % Math.max(1, Math.floor(200 / runs)) === 0).slice(0, runs);
for (const llm of candidates()) {
  const ttft: number[] = [], total: number[] = [];
  const samples: string[] = [];
  let failures = 0;
  for (const q of questions) {
    const t0 = performance.now();
    let first = -1, text = '';
    try {
      for await (const d of llm.stream(answerMessages(profile, [], q.utterance, q.category), AbortSignal.timeout(20_000))) {
        if (first < 0) first = performance.now() - t0;
        text += d;
      }
      ttft.push(first); total.push(performance.now() - t0);
      if (samples.length < 2) samples.push(`Q: ${q.utterance}\nA: ${text.trim()}`);
    } catch (e) { failures++; if (failures === 1) console.log(`  ${llm.name}: ${(e as Error).message.slice(0, 160)}`); }
  }
  console.log(`${llm.name} (${llm.model}): first token median ${pctl(ttft, 50).toFixed(0)} ms, p95 ${pctl(ttft, 95).toFixed(0)} ms; full answer median ${pctl(total, 50).toFixed(0)} ms; ${failures} failed of ${questions.length}`);
  for (const s of samples) console.log(`  ${s.replace(/\n/g, '\n  ')}`);
}
