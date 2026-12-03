import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectQuestion } from '../shared/question-detector.mjs';
import { evaluate, loadRows } from '../bench/detect.ts';

test('detects common interview questions and requests', () => {
  for (const q of ['Tell me about yourself.', 'Walk me through your resume.', 'What is a closure in JavaScript?', 'Design a URL shortener.', 'If the deadline moved, what would you do.', 'Aap ki biggest strength kya hai?']) {
    assert.equal(detectQuestion(q).isQuestion, true, q);
  }
});

test('ignores small talk and logistics', () => {
  for (const s of ['Can you hear me okay?', 'Let me share my screen.', 'Good morning, how are you?', 'Give me one second, I am opening the document.', 'Great, that makes sense.']) {
    assert.equal(detectQuestion(s).isQuestion, false, s);
  }
});

test('flags long non-matching utterances as uncertain for the classifier, but not small talk', () => {
  assert.equal(detectQuestion("I'd love to know more about the migration you mentioned.").uncertain, true);
  assert.equal(detectQuestion('Can you hear me okay?').uncertain, false);
  assert.equal(detectQuestion('Right.').uncertain, false);
});

test('classifies question types', () => {
  assert.equal(detectQuestion('Tell me about a time you disagreed with your manager.').type, 'behavioral');
  assert.equal(detectQuestion('How would you design a rate limiter?').type, 'system_design');
  assert.equal(detectQuestion('How would you reverse a linked list?').type, 'coding');
  assert.equal(detectQuestion('What is CORS and why does the browser enforce it?').type, 'technical');
});

test('meets the milestone 4 target on the evaluation set (optimistic: rules were written against it)', () => {
  const r = evaluate(loadRows());
  assert.ok(r.recall >= 0.9, `recall ${r.recall}`);
  assert.ok(r.falseTriggerRate <= 0.1, `false triggers ${r.falseTriggerRate}`);
});
