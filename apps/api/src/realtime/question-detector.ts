// Rule-based interview question detector (first stage; decision record 6: detection runs on the server).
// Ported from the milestone 4 proof of concept. Runs on finished interviewer utterances, and on stable
// partial text for speculative starts. Utterances marked `uncertain` go to the classifier model (milestone 8).
// Measured on docs/milestone-1/evaluation-set.csv and poc/fixtures/detector-holdout.csv by test/unit.detector.test.ts.

export type QuestionType = 'behavioral' | 'technical' | 'system_design' | 'coding' | 'introduction' | 'follow_up' | 'other';
export interface Detection { isQuestion: boolean; confidence: number; type: QuestionType; uncertain: boolean }

const INTERROGATIVE = /^(what|what's|whats|why|how|how's|when|where|who|whom|whose|which|can|could|would|will|do|does|did|are|is|have|has|should|shall|may|might|were|was|isn't|aren't|don't|didn't|won't|wouldn't|couldn't)\b/;
const IMPERATIVE = /^(please |kindly )?(tell|walk|describe|give|explain|talk|share|write|design|find|implement|reverse|introduce|define|compare|list|outline|elaborate|summarise|summarize|go)\b/;
const EMBEDDED = /\b(i'd like to hear|i would like to hear|i'm curious|i am curious|can you (tell|walk|explain|give|describe|share|elaborate|repeat)|could you (tell|walk|explain|give|describe|share|elaborate|repeat)|tell (me|us)|walk (me|us) through|talk (me|us) through|if you think about)\b/;
const URDU = /\b(kya|kyun|kyon|kaise|kaisay|kaun|kab|kahan|bataein|batayen|bataiye|bataen|bataen|batao|karenge|karein|karain|hai\?)\b/;
const DISCOURSE = /^((so|okay|ok|alright|all right|right|and|now|well|great|nice|interesting|good|sure|then|cool)[,.!]?\s+)+/;

// Interviewer small talk and meeting logistics that look like questions but need no answer.
const SMALL_TALK = [
  /\b(can|could) you (hear|see) (me|us|my screen|the screen)\b/,
  /\bcan everyone (hear|see)\b/,
  /\bhow are you( doing)?\b/,
  /\b(you're|you are) on mute\b/,
  /\bis my (audio|video|screen) (okay|working)\b/,
  /^give me (a|one) (second|sec|moment|minute)\b/,
  /^(one|just a) (second|sec|moment|minute)\b/,
  /^(let me|let's|let us|i'll|i will|i'm|i am|we'll|we will|we're)\b/,
];

const TYPE_RULES: [QuestionType, RegExp][] = [
  ['behavioral', /\b(tell me about a time|time (when|you)|describe a (situation|time|project)|give (me )?an example|example of|how do you handle|how did you handle|conflict|disagree|mistake|failed|failure|feedback|deadline|stakeholder|proud of|leadership|went above)\b/],
  ['system_design', /\b(design (a|an|the)|how would you design|scale|scalab|architecture|throughput|million users|rate limiter|url shortener|news feed)\b/],
  ['coding', /\b(array|linked list|string|palindrome|binary search|complexity|algorithm|function|tree|graph|cache|lru|trie|median|substring|sorted|debounce|reverse a)\b/],
  ['technical', /\b(react|javascript|typescript|node|database|sql|nosql|api|rest|http|cors|jwt|docker|kubernetes|aws|cloud|cach|index|transaction|thread|process|event loop|hooks?|encryption|xss|cdn|load balancer|git|test|microservice|monolith|queue|llm|rag|next\.js|server-side|postgres|mongodb|migrat|downtime)\b/],
  ['introduction', /\b(about yourself|introduce yourself|your background|walk me through your resume|why (do you want|should we|are you looking)|five years|strength|weakness|salary|notice period|start date|when can you start)\b/],
];

function sentences(text: string) {
  return text.split(/(?<=[.?!])\s+/).map((s) => s.trim()).filter(Boolean);
}

function scoreSentence(raw: string) {
  const s = raw.toLowerCase().replace(/[“”]/g, '"').replace(/[‘’]/g, "'").trim();
  if (!s) return 0;
  const core = s.replace(DISCOURSE, '');
  if (SMALL_TALK.some((re) => re.test(core) || re.test(s))) return -1;
  const endsQ = /\?\s*$/.test(s);
  const words = core.replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
  let score = 0;
  if (endsQ) score = Math.max(score, 0.8);
  if (INTERROGATIVE.test(core)) score = Math.max(score, words.length >= 3 ? 0.78 : 0.55);
  if (IMPERATIVE.test(core)) score = Math.max(score, 0.85);
  if (EMBEDDED.test(s)) score = Math.max(score, 0.82);
  if (URDU.test(s)) score = Math.max(score, 0.8);
  // "If the deadline moved, what would you do" : conditional clause, then a question clause.
  if (/^(if|when|suppose|say|imagine)\b/.test(core) && /,\s*(what|how|why|which|who|would|will|could|can|do|does)\b/.test(core)) score = Math.max(score, 0.8);
  if (endsQ && (INTERROGATIVE.test(core) || IMPERATIVE.test(core))) score = 0.95;
  return score;
}

/**
 * uncertain: rules found no question, but the utterance is long enough and not small talk,
 * so the server should ask the classifier model (second stage) before ignoring it.
 */
export function detectQuestion(text: string): Detection {
  const parts = sentences(text || '');
  let best = 0;
  let smallTalk = false;
  for (const p of parts) {
    const sc = scoreSentence(p);
    if (sc < 0) smallTalk = true;
    else best = Math.max(best, sc);
  }
  const lower = (text || '').toLowerCase();
  let type: QuestionType = 'other';
  if (best >= 0.6) {
    const words = lower.split(/\s+/).filter(Boolean).length;
    const found = TYPE_RULES.find(([, re]) => re.test(lower));
    if (found) type = found[0];
    else if (words <= 9 && /\b(that|it|this|them|those|then)\b/.test(lower)) type = 'follow_up';
  }
  const wordCount = lower.split(/\s+/).filter(Boolean).length;
  const uncertain = best < 0.6 && !smallTalk && wordCount >= 5;
  return { isQuestion: best >= 0.6, confidence: Number(Math.max(0, best).toFixed(2)), type, uncertain };
}
