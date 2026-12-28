// Yes/no questions the user's own data settles, answered without the AI:
// "a minimum of 7 years of experience?" against their years, "are you
// based in / able to work from <city>?" against where they live and how
// they want to work. Only what follows for certain is answered; anything
// else stays with the AI's careful rules (a guessed "no" can end an
// application, a guessed "yes" is a false claim).
import type { Applicant, Profile } from '../shared/types';
import { yearsAsked, yearsWorked } from '../shared/years';
import { degreeLevel, expandMajor } from './match';
import { countryNamed, norm, sameCountry, stateName, US_NAMES } from './places';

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

/** One city's name, or a longer one that starts with it ("New York City"): York is not New York. */
const sameCity = (a: string, b: string) => a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `);

const LEVEL_RANK: Record<string, number> = { high_school: 1, associate: 2, bachelor: 3, master: 4, doctorate: 5 };
const expandField = expandMajor;

// A question that takes something else instead ("or higher" only names the same thing's next steps).
const OR_ELSE = /\bor\b(?!\s+(?:higher|above|greater|more|better|beyond|advanced|an? (?:higher|advanced))\b)/i;
// Years of work, as the details and the resume count them: not of age, residence, a licence held,
// driving, sobriety, time since something, or a promise to stay (#486).
const OF_WORK = /\bexperience\b|\b(?:worked|employed)\b/i;
const NOT_OF_WORK = /\b(?:age|old|older|liv(?:e|ed|ing)|resid\w*|citizen\w*|licen[cs]\w*|driv\w*|convict\w*|conviction|felony|offen[cs]e|sober|sobriety|clean|since|commit\w*|willing|stay|remain|plan to|will you|would you|personal|volunteer\w*|hobby)\b/i;
/** The degrees a question names, without the job titles that share their words ("store associate", "Scrum Master"). */
const degreesIn = (q: string) => q
  .replace(/\bassociates?\b(?!['’]s?\b|\s+degrees?\b|\s+of\s+(?:arts|science|applied)\b|\s*(?:,|\/|or)\s*(?:a\s+)?(?:bachelor|master))/gi, ' ')
  .replace(/\b(?:scrum|web|head|quarter|brew|post)[ -]?masters?\b/gi, ' ');
// About other people's studies, or a course that gives no degree: the resume's degree says nothing.
const NOT_MY_DEGREE = /\b(?:mentor|teach|tutor|supervis|recruit|coach|advis|train)(?:e|ed|ing)?\b|\bboot\s?camp\b/i;
const DEGREE = /\b(degree|diploma|bachelor|master|doctorate|ph\.?d|associate)/i;

function educationAnswer(q: string, a: Applicant | Profile): Derived | null {
  if (!/^(?:is|are|do|does|did|have|has)\b/i.test(q)) return null;
  const entries = [...((a as Profile).education ?? [])];
  if (a.degree || a.major) entries.push({ school: a.school ?? '', degree: a.degree ?? '', level: '', major: a.major ?? '', start: '', end: a.graduation_year ?? '', gpa: a.gpa ?? '' });
  if (!entries.length || NOT_MY_DEGREE.test(q)) return null;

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
  const named = degreesIn(q);
  if (/\b(degree|diploma|bachelor|master|doctorate|ph\.?d|associate)/i.test(named)) {
    // "A Bachelor's or Master's degree": either will do, so the lowest one asked.
    const ranks = named.split(/\bor\b/i).map((part) => LEVEL_RANK[degreeLevel(part)] ?? 0).filter((r) => r > 0);
    const askedRank = ranks.length ? Math.min(...ranks) : 0;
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
      // "... or equivalent experience", "... or 5+ years of experience" (#438): enough years are a
      // yes, and too low a degree is no "no".
      if (OR_ELSE.test(q)) {
        const asked = yearsAsked(q);
        const have = yearsWorked(a);
        if (asked != null && have != null && have >= asked && /\byears?(?: of)?(?: (?:relevant|professional|work|working|industry))* experience\s*\??$/i.test(q)) {
          return { value: 'Yes', why: `you have ${have} years of experience` };
        }
        return null;
      }
      // If education is non-empty and the user's highest degree is strictly below the asked level (e.g. Bachelor's vs PhD), answer No locally.
      if (bestRank > 0 && bestRank < askedRank && !/\b(pursuing|enrolled|working toward|expected)\b/i.test(q)) {
        return { value: 'No', why: `your highest listed degree is ${bestLabel}` };
      }
    }
  }
  // 3. Student / graduation status: "Are you currently enrolled in a degree program?" / "Have you already graduated?"
  const nowYear = new Date().getFullYear();
  const latestEnd = Math.max(0, ...entries.map((e) => Number(/\b(19|20)\d{2}\b/.exec(e.end ?? '')?.[0] ?? 0)));
  if (latestEnd > 0) {
    if (/\b(currently enrolled(?=\s*(?:\?|$|or\b|as\b|(?:in|at) (?:an? |any |your )?(?:[\w'’-]+ ){0,4}(?:school|college|university|degree|studies|program))\b|\s*\?|\s*$)|current student|currently attending|currently pursuing a degree)\b/i.test(q)) {
      return latestEnd < nowYear
        ? { value: 'No', why: `your most recent degree ended in ${latestEnd}` }
        : { value: 'Yes', why: `your expected graduation is ${latestEnd}` };
    }
    if (/\b(have you (already )?graduated(?! from (?!(?:an? |your )?(?:[\w'’-]+ ){0,2}(?:college|university|school)\b))|completed your degree)\b/i.test(q)) {
      return latestEnd < nowYear
        ? { value: 'Yes', why: `you graduated in ${latestEnd}` }
        : null;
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
    if (!OF_WORK.test(q) || NOT_OF_WORK.test(q)) return null;
    const have = yearsWorked(a);
    if (have == null) return null;
    // "5+ years of experience or a Master's degree": the years alone don't settle it.
    if (have < asked && OR_ELSE.test(q) && (DEGREE.test(q) || /\bor (an? )?equivalent\b/i.test(q))) return null;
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
    if (home && there && sameCity(home, there)) return { value: 'Yes', why: `you live in ${a.city} and want ${pref || 'office or hybrid'} work` };
    return null;
  }
  // "Are you (currently) employed by Deloitte?": only the resume settles a
  // named employer (#403).
  const employer = namedEmployer(q);
  if (employer !== undefined) {
    if (employer === null) return null;
    const exp = (a as Profile).experience;
    if (!exp?.length) return null;
    const there = exp.filter((e) => sameEmployer(e.company, employer));
    if (!there.length) return { value: 'No', why: `your resume doesn't list ${employer}` };
    const past = /\b(have been|were you|ever|previously|in the past|formerly)\b/i.test(q);
    // "Amazon" and "Amazon Web Services" may be one employer, "Delta" and "Delta Dental" are not: only the person knows (#489).
    if (!there.some((e) => exactEmployer(e.company, employer))) return null;
    if (there.some((e) => e.current) || past) return { value: 'Yes', why: `your resume lists ${employer}` };
    return null;
  }
  // "Are you currently employed?"
  if (/^are you (currently |presently )?employed\b/i.test(q)) {
    const exp = (a as Profile).experience;
    if (exp?.length) {
      const current = exp.some((e) => e.current);
      return current ? { value: 'Yes', why: `your resume lists a current role` } : { value: 'No', why: `none of your listed roles are current` };
    }
  }
  // "Are you currently located in / based in the US / Texas / Austin?"
  const located = /\b(?:currently )?(?:located|based|living|reside|residing) in (?:the )?([a-z .]+?)(?:\?|$| or | and |,)/i.exec(q);
  // "In the US or Canada?": yes for either, no only when every place is a country and none is theirs (#438).
  const either = located && /^are you|^do you/i.test(q) ? placesOffered(q.slice(located.index)) : [];
  if (either.length > 1) {
    const mine = a.country ?? '';
    if (!mine) return null;
    const lives = either.some((p) => sameCountry(p, mine) || norm(p) === home || (!!a.state && norm(p) === norm(stateName(a.state))));
    if (lives) return { value: 'Yes', why: `you live in ${[a.city, a.state, a.country].filter(Boolean).join(', ')}` };
    return either.every((p) => countryNamed(p)) ? { value: 'No', why: `you live in ${mine}` } : null;
  }
  if (located && /^are you|^do you/i.test(q)) {
    const place = norm(located[1] ?? '');
    const country = norm(a.country ?? '');
    const myState = norm(a.state ?? '');
    const myStateFull = a.state ? norm(stateName(a.state)) : '';
    if (!place || !country) return null;
    const isUS = US_NAMES.includes(place) || place === 'us' || place === 'usa' || place === 'u s';
    if (isUS) return US_NAMES.includes(country) ? { value: 'Yes', why: `you live in ${a.country}` } : { value: 'No', why: `you live in ${a.country}` };
    if (place === country || (home && place === home) || (myState && (place === myState || place === myStateFull))) {
      return { value: 'Yes', why: `you live in ${[a.city, a.state, a.country].filter(Boolean).join(', ')}` };
    }
    return null;
  }
  return null;
}

/** The places "in the US, Canada or Mexico" offers; none when it offers no choice. A state after its city is part of it. */
function placesOffered(text: string): string[] {
  const said = /\bin (?:the )?([^?;()]+)/i.exec(text)?.[1] ?? '';
  if (!/\bor\b/i.test(said)) return [];
  return said.split(/\bor\b/i).flatMap((side) => {
    const parts = side.split(',').map((p) => p.trim().replace(/^(?:the|in|in the)\s+/i, '')).filter(Boolean);
    return parts.filter((p, i) => i === 0 || !!countryNamed(p) && p.length > 2 || /^(US|UK)$/.test(p));
  });
}

/**
 * The employer an "employed by/with/at X" question names: undefined when it
 * names none, null when it names a kind of employer (a government agency, a
 * competitor) that the resume can't settle.
 */
export function namedEmployer(q: string): string | null | undefined {
  if (!/^(are|have|were|do) you\b/i.test(q.trim())) return undefined;
  // The last "employed by" names the company: "employed with or have been
  // employed by Deloitte".
  const last = [...q.matchAll(/\b(?:employed (?:by|with|at|for)|(?:worked|working) (?:at|for)) (?:the )?/gi)].at(-1);
  if (!last) return undefined;
  // Only the person's own employment: "experience working at a startup", "comfortable working at
  // heights" and "a relative employed by Acme" ask something else (#437).
  if (!EMPLOYMENT.test(q.slice(0, last.index).trim())) return undefined;
  const raw = /^[^?,.;:()]*/.exec(q.slice(last.index + last[0].length))?.[0].trim();
  if (!raw) return undefined;
  // An employer's name is capitalized: "have you worked at heights" names none.
  if (/^work/i.test(last[0]) && !/^[A-Z0-9]/.test(raw)) return undefined;
  const name = raw.split(/\s+(?:or|and|in|as|within|during|at any|since|before|prior)\b/i)[0]!.trim();
  if (!name || /^(a|an|any|one|our|this|us|another|the same|same)\b/i.test(name)) return null;
  if (/\b(government|agency|federal|competitor|client|customer|vendor|supplier|military|company|companies|employer|organization|firm|subsidiar|affiliate)/i.test(name)) return null;
  return name;
}

// What may stand between "are you" and "employed by".
const EMPLOYMENT = /^(?:are|have|were|do|did) you(?:[\s,()/]+(?:you|are|were|have|has|had|been|be|or|and|ever|currently|current|presently|previously|formerly|recently|now|already|directly|either|before|in|the|past|at|any|time|point|last|within|\d+|months?|years?|employed|worked|working|by|with|for))*[\s,()/]*$/i;

const SUFFIX = /\b(inc|llc|ltd|limited|corp|corporation|co|company|group|plc|gmbh|llp|lp|the|and|&)\b/g;
const employerKey = (s: string) => norm(s).replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();
const exactEmployer = (company: string, named: string) => employerKey(company) !== '' && employerKey(company) === employerKey(named);
/** Whether two names are, or may be, one employer: the same, or one starting with the other. */
export function sameEmployer(company: string, named: string): boolean {
  const [a, b] = [employerKey(company), employerKey(named)];
  return !!a && !!b && (a === b || a.startsWith(b + ' ') || b.startsWith(a + ' '));
}
