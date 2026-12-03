// Question detection accuracy (milestone 7 target: 90% of questions detected on the test set).
// The evaluation set was written alongside the rules, so its score is optimistic; the holdout set was
// written afterwards and is the fairer number. Utterances the rules miss but mark `uncertain` go to the
// classifier model in milestone 8.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectQuestion } from '../src/realtime/question-detector';
import { parseCsv } from './helpers/csv';

function evaluate(rows: Record<string, string>[], transform = (s: string) => s) {
  let tp = 0, fn = 0, fp = 0, tn = 0, rescuable = 0;
  for (const r of rows) {
    const d = detectQuestion(transform(r.utterance));
    const want = r.label === 'question';
    if (want && d.isQuestion) tp++;
    else if (want) { fn++; if (d.uncertain) rescuable++; }
    else if (d.isQuestion) fp++;
    else tn++;
  }
  return { recall: tp / (tp + fn), falseTriggers: fp / (fp + tn), recallWithClassifier: (tp + rescuable) / (tp + fn), n: rows.length };
}

const evalSet = parseCsv(readFileSync(join(__dirname, '..', '..', '..', 'docs', 'milestone-1', 'evaluation-set.csv'), 'utf8'));
const holdout = parseCsv(readFileSync(join(__dirname, 'fixtures', 'detector-holdout.csv'), 'utf8'));
const noMarks = (s: string) => s.replace(/\?/g, '.');
const results = {
  evaluationSet: evaluate(evalSet),
  evaluationSetNoQuestionMarks: evaluate(evalSet, noMarks),
  holdout: evaluate(holdout),
  holdoutNoQuestionMarks: evaluate(holdout, noMarks),
};

afterAll(() => {
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  // Printed so the milestone notes can quote the measured numbers.
  console.log(Object.entries(results).map(([k, r]) => `${k} (n=${r.n}): recall ${pct(r.recall)}, false triggers ${pct(r.falseTriggers)}, recall if uncertain cases reach the classifier ${pct(r.recallWithClassifier)}`).join('\n'));
});

test('meets the 90% detection target on the evaluation set, with at most 10% false triggers', () => {
  expect(results.evaluationSet.recall).toBeGreaterThanOrEqual(0.9);
  expect(results.evaluationSet.falseTriggers).toBeLessThanOrEqual(0.1);
});

test('holdout does not regress below the milestone 4 baseline', () => {
  expect(results.holdout.recall).toBeGreaterThanOrEqual(0.8);
  expect(results.holdout.recallWithClassifier).toBeGreaterThanOrEqual(0.9);
});

test('small talk and logistics are not questions', () => {
  for (const s of ['Can you hear me okay?', 'How are you doing today?', "Give me a second, I'm sharing my screen.", "You're on mute."]) expect(detectQuestion(s).isQuestion).toBe(false);
});

test('classifies question types', () => {
  expect(detectQuestion('Tell me about a time you disagreed with your manager.').type).toBe('behavioral');
  expect(detectQuestion('How would you design a URL shortener?').type).toBe('system_design');
  expect(detectQuestion('Kya aap apne last project ke baare mein bata sakte hain?').isQuestion).toBe(true);
});
