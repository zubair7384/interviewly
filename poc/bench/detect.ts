// Measures the question detector on docs/milestone-1/evaluation-set.csv.
// Milestone 4 target: at least 90% of questions detected, at most 10% of non-questions triggered.
// The rules were written by the same person who wrote the evaluation set, so these scores are optimistic.
// fixtures/detector-holdout.csv holds phrasings written after the rules, as a fairer check.
// Also reports a variant with question marks removed, because speech-to-text may drop them.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { parseCsv } from './csv.ts';
import { detectQuestion } from '../shared/question-detector.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const csvPath = join(here, '..', '..', 'docs', 'milestone-1', 'evaluation-set.csv');

export interface DetectResult { recall: number; falseTriggerRate: number; questions: number; nonQuestions: number; misses: string[]; falseTriggers: string[]; missesSentToClassifier: number }

export function evaluate(rows: Record<string, string>[], transform: (s: string) => string = (s) => s): DetectResult {
  let tp = 0, fn = 0, fp = 0, tn = 0, unsure = 0;
  const misses: string[] = [], falseTriggers: string[] = [];
  for (const r of rows) {
    const text = transform(r.utterance);
    const res = detectQuestion(text);
    const got = res.isQuestion;
    const want = r.label === 'question';
    if (!got && res.uncertain && want) unsure++;
    if (want && got) tp++;
    else if (want) { fn++; misses.push(`${r.id}: ${text}`); }
    else if (got) { fp++; falseTriggers.push(`${r.id}: ${text}`); }
    else tn++;
  }
  return { recall: tp / (tp + fn), falseTriggerRate: fp / (fp + tn), questions: tp + fn, nonQuestions: fp + tn, misses, falseTriggers, missesSentToClassifier: unsure };
}

export function loadRows() {
  return parseCsv(readFileSync(csvPath, 'utf8'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rows = loadRows();
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const show = (label: string, r: DetectResult) => {
    const ok = r.recall >= 0.9 && r.falseTriggerRate <= 0.1;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: detected ${pct(r.recall)} of ${r.questions} questions, triggered on ${pct(r.falseTriggerRate)} of ${r.nonQuestions} non-questions`);
    if (r.misses.length) console.log(`        ${r.missesSentToClassifier} of ${r.misses.length} misses would go to the classifier model (second stage)`);
    for (const m of r.misses) console.log(`        missed   ${m}`);
    for (const f of r.falseTriggers) console.log(`        wrong    ${f}`);
  };
  show('whole set', evaluate(rows));
  show('odd rows only', evaluate(rows.filter((_, i) => i % 2 === 1)));
  const holdout = parseCsv(readFileSync(join(here, '..', 'fixtures', 'detector-holdout.csv'), 'utf8'));
  show('holdout phrasings', evaluate(holdout));
  show('holdout without question marks', evaluate(holdout, (s) => s.replace(/\?/g, '.')));
  show('without question marks', evaluate(rows, (s) => s.replace(/\?/g, '.')));
}
