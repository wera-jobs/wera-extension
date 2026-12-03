// Yes/no questions the user's own data settles, answered without the AI:
// "a minimum of 7 years of experience?" against their years, "are you
// based in / able to work from <city>?" against where they live and how
// they want to work. Only what follows for certain is answered; anything
// else stays with the AI's careful rules (a guessed "no" can end an
// application, a guessed "yes" is a false claim).
import type { Applicant, Profile } from '../shared/types';
import { yearsAsked, yearsWorked } from '../shared/years';
import { degreeLevel } from './match';
import { norm, US_NAMES } from './places';

export { yearsAsked, yearsWorked } from '../shared/years';

export interface Derived {
  value: 'Yes' | 'No';
  /** Where it came from, as the panel shows it. */
  why: string;
}

// Experience in general, not with one tool: then the whole career counts.
const GENERAL = /^(?:do|does) you have (?:a )?(?:minimum of |at least |more than |over )?[\w\s+()]*?(?:years?|yrs?)\b(?: of)? (?:(?:full[- ]time |relevant |professional |industry |work |working |post[- ]graduate |paid )*)(?:experience|work experience)(?: (?:building software|in software|as an? [\w\s-]+|in (?:a|an) [\w\s-]+ role|in the industry|in this field|working))?\s*\??$/i;

/** A place's words to compare ("San Francisco, CA" and "San Francisco, California" share "san francisco"). */
const city = (s: string) => norm(s.split(',')[0] ?? '');

const LEVEL_RANK: Record<string, number> = { high_school: 1, associate: 2, bachelor: 3, master: 4, doctorate: 5 };

const FIELD_ALIASES: [string, string[]][] = [
  ['computer science', ['cs', 'comp sci', 'computing', 'computer sciences']],
  ['computer engineering', ['ce', 'comp eng']],
  ['software engineering', ['swe', 'software development']],
  ['electrical engineering', ['ee']],
  ['mechanical engineering', ['me']],
  ['data science', ['ds', 'data analytics']],
  ['machine learning', ['ml']],
  ['artificial intelligence', ['ai']],
  ['information technology', ['it', 'information systems', 'mis']],
  ['business administration', ['mba', 'bba', 'business']],
  ['mathematics', ['math', 'applied mathematics', 'applied math']],
];

function expandField(raw: string): string[] {
  const n = norm(raw);
  if (!n) return [];
  const out = new Set([n]);
  for (const [canon, alts] of FIELD_ALIASES) {
    if (n === canon || alts.includes(n) || n.includes(canon)) {
      out.add(canon);
      for (const a of alts) out.add(a);
    }
  }
  return [...out];
}

function educationAnswer(q: string, a: Applicant | Profile): Derived | null {
  if (!/^(?:is|are|do|does|did|have|has)\b/i.test(q)) return null;
  const entries = [...((a as Profile).education ?? [])];
  if (a.degree || a.major) entries.push({ school: a.school ?? '', degree: a.degree ?? '', level: '', major: a.major ?? '', start: '', end: a.graduation_year ?? '', gpa: a.gpa ?? '' });
  if (!entries.length) return null;

  // 1. Field-of-study / major yes/no: "Is your degree in Computer Science?", "Do you have a degree in CS or related field?"
  const inField = /\b(?:degree|major|background|graduat(?:e|ed|ing)|bachelor'?s?|master'?s?|ph\.?d|doctorate|b\.?s\.?|m\.?s\.?)\b[^?]{0,30}\bin\s+([a-z0-9 /&+#.-]{2,60}?)(?:\s+or\s+(?:a\s+)?(?:related|similar|equivalent)\b|\?|$)/i.exec(q);
  if (inField?.[1]) {
    const askedParts = inField[1].split(/\s*(?:,|\/|\bor\b)\s*/i).map((s) => s.replace(/^(a|an|the)\s+/i, '').trim()).filter(Boolean);
    const askedTerms = new Set(askedParts.flatMap(expandField));
    for (const e of entries) {
      const text = `${e.degree} ${e.major}`.trim();
      if (!text) continue;
      const haveTerms = new Set([...expandField(e.major ?? ''), ...expandField(e.degree ?? '')]);
      const hay = ` ${norm(text)} `;
      for (const term of askedTerms) {
        if (haveTerms.has(term) || (term.length >= 4 && hay.includes(` ${term} `))) {
          const label = e.degree && e.major && !e.degree.toLowerCase().includes(e.major.toLowerCase()) ? `${e.degree} in ${e.major}` : (e.degree || e.major);
          return { value: 'Yes', why: `your resume lists ${label}` };
        }
      }
    }
    return null;
  }

  // 2. Degree-level yes/no: "Do you have a Bachelor's degree (or higher)?"
  if (/\b(degree|diploma|bachelor|master|doctorate|ph\.?d|associate)\b/i.test(q)) {
    const askedLevel = degreeLevel(q);
    const askedRank = LEVEL_RANK[askedLevel] ?? 0;
    if (askedRank > 0) {
      let bestRank = 0;
      let bestLabel = '';
      for (const e of entries) {
        const lvl = e.level || degreeLevel(e.degree ?? '');
        const r = LEVEL_RANK[lvl] ?? 0;
        if (r > bestRank) {
          bestRank = r;
          bestLabel = e.degree || lvl;
        }
      }
      if (bestRank >= askedRank) {
        return { value: 'Yes', why: `your resume lists ${bestLabel}` };
      }
    }
  }
  return null;
}

/**
 * The answer the data settles for a yes/no question, or null. ctx.jobLocation
 * is where the job is; the question's own words come first.
 */
export function derivedAnswer(question: string, a: Applicant | Profile, ctx: { jobLocation?: string } = {}): Derived | null {
  const q = question.replace(/\s+/g, ' ').trim();
  const edu = educationAnswer(q, a);
  if (edu) return edu;
  const asked = yearsAsked(q);
  if (asked != null) {
    const have = yearsWorked(a);
    if (have == null) return null;
    // Fewer years in all than asked: fewer with any one tool too. A sure no.
    if (have < asked) return { value: 'No', why: `you have ${have} year${have === 1 ? '' : 's'} of experience` };
    // Enough years in all: a sure yes only when the question is about experience in general.
    if (GENERAL.test(q)) return { value: 'Yes', why: `you have ${have} years of experience` };
    return null;
  }
  const home = city(a.city ?? '');
  const job = ctx.jobLocation ?? '';
  // "Are you able to work from our San Francisco office three days a week?" / "commit to work from our offices…"
  if (/\b(work|commute|come in|be) (from|in|into|to) (our|the)\b.*\boffices?\b|\bcommit to (work(ing)? )?(from|in) (our|the) offices?|\bin[- ]office\b.*\b(days?|week)\b|\banchor days\b/i.test(q)) {
    const pref = (a.work_preference ?? '').toLowerCase();
    if (pref === 'remote') return null; // their call: they said they want remote
    const named = /\b(?:our|the) ([A-Z][a-zA-Z.]+(?: [A-Z][a-zA-Z.]+)*) office/.exec(question)?.[1] ?? '';
    const there = named && !/^(US|U\.S\.|United States)$/.test(named) ? norm(named) : city(job);
    if (home && there && (there.includes(home) || home.includes(there))) return { value: 'Yes', why: `you live in ${a.city} and want ${pref || 'office or hybrid'} work` };
    return null;
  }
  // "Are you currently located in / based in the US?"
  const located = /\b(?:currently )?(?:located|based|living|reside|residing) in (?:the )?([a-z .]+?)(?:\?|$| or | and |,)/i.exec(q);
  if (located && /^are you|^do you/i.test(q)) {
    const place = norm(located[1] ?? '');
    const country = norm(a.country ?? '');
    if (!place || !country) return null;
    const isUS = US_NAMES.includes(place) || place === 'us' || place === 'usa' || place === 'u s';
    if (isUS) return US_NAMES.includes(country) ? { value: 'Yes', why: `you live in ${a.country}` } : { value: 'No', why: `you live in ${a.country}` };
    if (place === country || (home && place === home)) return { value: 'Yes', why: `you live in ${[a.city, a.country].filter(Boolean).join(', ')}` };
    return null;
  }
  return null;
}
