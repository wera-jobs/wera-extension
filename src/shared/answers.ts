// Answers the user gave on application forms, so the same question on the
// next form is filled the same way. They live in Wera (every connected
// browser shares them); this module matches questions to answers. Older
// versions kept them in this browser only: those are moved to Wera once.

export interface SavedAnswer {
  id?: number;
  question: string;
  answer: string;
  company: string;
  kind?: 'text' | 'long' | 'choice';
  at: number;
}

const LEGACY_KEY = 'wera.answers';

const STOP = new Set(['the', 'a', 'an', 'to', 'of', 'and', 'or', 'you', 'your', 'in', 'for', 'at', 'with', 'is', 'are', 'do', 'please', 'this', 'our', 'we', 'us', 'what', 'why', 'how', 'tell', 'describe', 'any', 'have', 'will', 'can', 'if']);

function words(q: string): Set<string> {
  return new Set(q.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
}

/** The question normalized as Wera keys it (case, punctuation, a "required" marker). */
export function answerKey(q: string): string {
  return q.toLowerCase().trim().replace(/\s*(\*|\(required\)|required)\s*$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** How alike two questions are (0 to 1): shared meaningful words. */
export function similarity(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / Math.max(x.size, y.size);
}

// Words that don't change what a question asks: "for this role" and "for this position" ask the same.
const GENERIC = new Set([...STOP, 'as', 'be', 'been', 'by', 'on', 'it', 'its', 'if', 'i', 'my', 'me', 'so', 'from', 'that', 'there', 'does', 'did', 'has', 'had', 'was', 'were', 'would',
  'could', 'should', 'may', 'which', 'where', 'when', 'who', 'here', 'about', 'briefly', 'kindly', 'provide', 'enter', 'select', 'share', 'let', 'know', 'give', 'list', 'indicate', 'specify', 'state',
  'currently', 'current', 'presently', 'ever', 'previously', 'already', 'now', 'total', 'overall', 'approximately', 'following', 'below', 'above', 'applicable', 'optional', 'required',
  'role', 'position', 'job', 'opportunity', 'opening', 'company', 'organization', 'team', 'work', 'working', 'join', 'apply', 'applying', 'application',
  'hold', 'possess', 'like', 'want', 'interested', 'willing', 'able', 'open', 'comfortable', 'desired', 'expected', 'preferred', 'expectation', 'expectations', 'requirement', 'requirements',
  'amount', 'number', 'many', 'much', 'level', 'details', 'information', 'question', 'answer', 'yes', 'legally', 'future', 'past', 'e', 'g', 's', 't', 'll', 're', 've', 'd']);

/** What a question is about: its telling words, short ones and numbers included ("C++", "Go", "3"). */
function subject(q: string): string[] {
  const raw = q.replace(/\bIT\b/g, 'infotech').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#]*/gu) ?? [];
  return [...new Set(raw)].filter((w) => !GENERIC.has(w));
}

/** "relocate" and "relocating", "salary" and "salaries": one word written two ways. */
function sameWord(a: string, b: string): boolean {
  if (a === b || a === `${b}s` || b === `${a}s`) return true;
  const root = (w: string) => w.replace(/(ing|ed|es|ies|e|s|y)$/, '');
  return a.length > 4 && b.length > 4 && root(a) === root(b);
}

/**
 * Whether two similar questions ask about the same thing: "years with
 * Python" is not "years with Java", nor plain "years", and "3 days a
 * week" is not "5" (#439). A word only one of them has is a difference;
 * so an answer goes to a reworded question, never to another subject.
 */
export function sameSubject(a: string, b: string): boolean {
  const x = subject(a);
  const y = subject(b);
  return x.every((w) => y.some((v) => sameWord(w, v))) && y.every((w) => x.some((v) => sameWord(w, v)));
}

/** A company's name as its answers mention it: no "Inc.", "Technologies" or punctuation. */
function companyCore(name: string): string {
  return name.toLowerCase().replace(/[.,]/g, ' ')
    .replace(/\b(inc|llc|ltd|corp|corporation|co|company|technologies|technology|labs|group|holdings|plc|gmbh)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

/**
 * Whether an answer given on one company's form can be given on
 * another's: not when it or its question names that company ("Why
 * Stripe?" answered for Stripe is no answer for Ramp).
 */
export function reusableFor(a: { question: string; answer: string; company?: string }, company: string): boolean {
  const theirs = companyCore(a.company ?? '');
  const ours = companyCore(company);
  if (theirs.length < 2 || !ours || theirs === ours) return true;
  const named = new RegExp(`(^|[^\\p{L}\\p{N}])${theirs.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'iu');
  return !named.test(a.question) && !named.test(a.answer);
}

/**
 * The answer to this question, or to one very like it (the closest, then
 * the newest). With the company the form is for, answers that name
 * another company are left out.
 */
export function bestAnswer<T extends { question: string; answer: string; company?: string }>(all: T[], question: string, min = 0.75, company = ''): T | null {
  const key = answerKey(question);
  if (!key) return null;
  const list = company ? all.filter((a) => reusableFor(a, company)) : all;
  const exact = list.find((a) => answerKey(a.question) === key);
  if (exact) return exact;
  let best: T | null = null;
  let score = min;
  for (const a of list) {
    const s = similarity(a.question, question);
    if (s >= score && (s > score || !best) && sameSubject(a.question, question)) {
      best = a;
      score = s;
    }
  }
  return best;
}

/** Earlier answers to questions like this one, best first (for open questions). */
export function matchAnswers(list: SavedAnswer[], question: string, limit = 3, company = ''): SavedAnswer[] {
  return list
    .filter((a) => !company || reusableFor(a, company))
    .map((a) => ({ a, s: answerKey(a.question) === answerKey(question) ? 1 : similarity(a.question, question) }))
    .filter((x) => x.s >= 0.5)
    .sort((x, y) => y.s - x.s || y.a.at - x.a.at)
    .slice(0, limit)
    .map((x) => x.a);
}

/** Answers an older version kept in this browser (to move to Wera). */
export async function loadLegacyAnswers(): Promise<SavedAnswer[]> {
  const got = await chrome.storage.local.get(LEGACY_KEY);
  return (got[LEGACY_KEY] as SavedAnswer[] | undefined) ?? [];
}

export async function clearLegacyAnswers(): Promise<void> {
  await chrome.storage.local.remove(LEGACY_KEY);
}
