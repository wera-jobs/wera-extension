// Matching a value to a list's choices the way a person would: by
// wording, then by meaning ("Male" is "Man", "I am not a protected
// veteran" is never "I am a protected veteran", "B.S." is a bachelor's,
// "Dallas, TX" is "Dallas, Texas, United States", 5 years is "3-5 years").
import { DECLINE, SELF_ID } from '../shared/selfId';
import type { FieldPurpose } from '../shared/types';
import type { Option } from './fields';
import { CA_PROVINCES, countryAliases, norm, US_NAMES, US_STATES } from './places';
import { alternatives, firstChoice } from './values';

// What the details' self-identification and education answers mean, as forms word them.
const MEANINGS: Partial<Record<FieldPurpose, [RegExp, RegExp][]>> = {
  gender: [
    [/^(male|man|m)$/, /^(male|man|men|cis ?(gender )?(male|man))\b|\bhe ?\/ ?him/],
    [/^(female|woman|f)$/, /^(female|woman|women|cis ?(gender )?(female|woman))\b|\bshe ?\/ ?her/],
    [/non.?binary|genderqueer|gender non/, /non.?binary|genderqueer|gender ?non|gender ?fluid|gender ?expansive/],
  ],
  pronouns: [
    [/\bhe\s*\/\s*they\b/, /\bhe\s*\/\s*they\b/],
    [/\bshe\s*\/\s*they\b/, /\bshe\s*\/\s*they\b/],
    [/\bhe\s*\/\s*him\b/, /\bhe\s*\/\s*him(?:\s*\/\s*his)?\b/],
    [/\bshe\s*\/\s*her\b/, /\bshe\s*\/\s*her(?:\s*\/\s*hers)?\b/],
    [/\bthey\s*\/\s*them\b/, /\bthey\s*\/\s*them(?:\s*\/\s*theirs)?\b/],
  ],
  sexual_orientation: [
    [/heterosexual|straight/, /heterosexual|straight/],
    [/gay|lesbian|homosexual/, /gay|lesbian|homosexual/],
    [/bisexual/, /bisexual/],
    [/asexual/, /asexual/],
    [/pansexual/, /pansexual/],
    [/queer/, /queer/],
  ],
  race: [
    [/black|african/, /black|african american/],
    [/^white/, /^(?:(?:non[- ]?hispanic|not hispanic or latino)[^a-z]+)?(?:white|caucasian)\b/],
    [/^asian/, /^(?:(?:non[- ]?hispanic|not hispanic or latino)[^a-z]+)?asian\b/],
    [/american indian|alaska/, /american indian|alaska(n)? native|native american|indigenous/],
    [/hawaiian|pacific/, /hawaiian|pacific islander/],
    [/two or more|multi/, /two or more|multi.?racial|multiple races|mixed/],
    [/hispanic|latin/, /hispanic|latin[oaxe]/],
  ],
  disability: [
    [/^no\b|do not have|don.?t have/, /^no\b|do not have|don.?t have|not have a disab/],
    [/^yes\b|have a disab/, /^yes\b|i have a disab|have (or have )?had a disab/],
  ],
  // "F-1 OPT" is "F-1 Student – OPT (Optional Practical Training)", never the CPT beside it.
  visa_status: [
    [/\bcpt\b|curricular practical/, /\bcpt\b|curricular practical/],
    [/\bopt\b|optional practical/, /\bopt\b|optional practical/],
    [/\bh-?1b\b/, /\bh-?1-?b\b/],
    [/\bh-?4\b/, /\bh-?4\b/],
    [/\btn\b/, /\btn\b/],
    [/\bl-?1\b/, /\bl-?1\b/],
    [/\bo-?1\b/, /\bo-?1\b/],
    [/\bj-?1\b/, /\bj-?1\b/],
    [/\bf-?1\b/, /^(?!.*\b(opt|cpt)\b).*\bf-?1\b/],
    [/green card|permanent resident|\blpr\b/, /permanent resident|green card/],
    // A citizen of here: not "a Canadian citizen eligible for a TN visa", nor anyone on a visa.
    [/\bcitizen\b/, /^(?!.*\bnon[- ]?(us |u\.s\. )?citizen)(?!.*\b(visa|tn|e-?3|h-?1-?b)\b).*(^|\b(u\.? ?s\.?(a\.?)?|united states|american|an?|the|full|naturali[sz]ed|born|or) )citizen\b/],
    [/refugee|asyl/, /refugee|asyl/],
    [/\bead\b|employment authori[sz]ation/, /\bead\b|employment authori[sz]ation/],
  ],
  phone_type: [
    [/mobile|cell|wireless/, /\b(mobile|cell(ular)?|wireless|personal)\b/],
    [/home|landline/, /\b(home|landline|residential)\b/],
    [/work|office|business/, /\b(work|office|business)\b/],
  ],
  work_preference: [
    [/remote|wfh|work from home|telecommute/, /\b(remote|work from home|wfh|telecommute)\b/],
    [/hybrid|flexible/, /\b(hybrid|flexible|partially remote)\b/],
    [/on.?site|in.?office|in.?person/, /\b(on[- ]?site|in[- ]?office|in[- ]?person)\b/],
  ],
  notice_period: [
    [/immediate|asap|\bnow\b|\b0\s*(week|day|month)/, /\b(immediate(ly)?|asap|now|0\s*(week|day|month))\b/],
    [/\b(2|two)\s*weeks?\b|\b14\s*days?\b/, /\b(2|two)\s*weeks?\b|\b14\s*days?\b|\b15\s*[-–]\s*30\s*days?\b/],
    [/\b(1|one)\s*month\b|\b(4|four)\s*weeks?\b|\b30\s*days?\b/, /\b(1|one)\s*month\b|\b(4|four)\s*weeks?\b|\b30\s*days?\b/],
  ],
  security_clearance: [
    [/^(none|no|n\/a)$|no clearance/, /^(none|no|no clearance|not applicable)\b/],
    [/ts\s*\/?\s*sci|top secret.*sci/, /ts\s*\/?\s*sci|top secret.*sci/],
    // Never a higher clearance than the person's (#443).
    [/top secret/, /^(?!.*\bsci\b).*top secret|^yes\b/],
    [/\bsecret\b/, /^(?!.*top[ -]secret).*\bsecret\b|^yes\b/],
  ],
};

const LEVELS: [string, RegExp][] = [
  ['doctorate', /\b(ph\.? ?d|doctor|doctorate|doctoral|d\.?phil|ed\.?d|j\.?d|m\.?d|pharm\.?d|d\.?d\.?s)\b/],
  ['master', /\b(master(?!s?['’]?s? (?!of\b|in\b|degree|level|or\b|program|student|thesis|and\b|business|science|arts|education|engineering|public|social|fine|applied|professional)[a-z])|masters|m\.? ?s\.?(?:c|e|w)?|m\.? ?a|mba|m\.?eng|meng|m\.?e(?=\.|\s|$)|msn|mph|mfa|m\.?p\.?a|m\.?p\.?p|m\.?arch|m\.?com|ll\.?m|post-?grad(?:uate)?|graduate(?: degree)?)\b/],
  ['bachelor', /\b(bachelor|bachelors|b\.? ?s\.?(?:c|e)?|b\.? ?a|bba|b\.?eng|beng|b\.?e(?=\.|\s|$)|bsn|b\.?tech|b\.?arch|b\.?com|ll\.?b|undergraduate|4.year)\b/],
  ['associate', /\b(associate|associates|a\.a\.s\.?|aas|a\.s\.?|a\.a\.?|adn|2.year)\b/],
  ['high_school', /high school|secondary|ged|diploma/],
];

// Degrees of one level are different degrees: a PhD is no M.D., a Master of Science no M.B.A.
// Explicit degree prefixes (B.S., M.S., B.A., M.A.) come before field words (business, public health)
// so "B.S. in Business Administration" matches "Bachelor of Science".
const DEGREE_KINDS: [string, RegExp][] = [
  ['medicine', /\bm\.? ?d\b|\bmedicine\b/],
  ['pharmacy', /pharm/],
  ['law', /\bj\.? ?d\b|\bjuris\b|\bll\.?[mb]\b|\blaw\b/],
  ['philosophy', /\bph\.? ?d\b|\bd\.?phil\b|\bphilosophy\b/],
  ['education', /\bed\.? ?d\b|\bm\.?ed\b|\bof education\b/],
  ['business', /\bm\.?b\.?a\b|\bb\.?b\.?a\b|\bof business\b/],
  ['nursing', /\bmsn\b|\bbsn\b|\badn\b|\bof nursing\b/],
  ['fine arts', /\bm\.?f\.?a\b|\bb\.?f\.?a\b|\bfine arts\b/],
  ['public health', /\bm\.?p\.?h\b|\bof public health\b/],
  ['engineering', /\bm\.?eng\b|\bb\.?eng\b|\bm\.?s\.?e\b|\bb\.?s\.?e\b|\bb\.?tech\b|\bof engineering\b/],
  ['science', /\b[mb]\.? ?s\.?c?\b|\bof science\b/],
  ['arts', /\b[mb]\.? ?a\b|\bof arts\b/],
  ['business', /\bbusiness\b/],
  ['nursing', /\bnursing\b/],
  ['public health', /\bpublic health\b/],
];

const degreeKind = (text: string) => DEGREE_KINDS.find(([, re]) => re.test(text.toLowerCase().replace(/[’']/g, '')))?.[0] ?? '';

/**
 * The option that is this degree, among options of its level: the same
 * degree, else one that says only the level. A value that names no degree
 * takes a list's only one, but does not pick among several.
 */
function sameDegree(options: Option[], value: string): Option | null {
  const kind = degreeKind(value);
  const plain = options.find((o) => !degreeKind(o.label));
  if (kind) return options.find((o) => degreeKind(o.label) === kind) ?? plain ?? null;
  return plain ?? (options.length === 1 ? options[0]! : null);
}

/** A degree's level ("B.S. in Biology" is bachelor), '' when unclear. */
export function degreeLevel(text: string): string {
  // Uppercase "AS" / "AA" (e.g. "AS Degree") is an Associate degree, never the lowercase English word "as".
  if (/\b(AS|AA)\b/.test(text) && !/\b(master|bachelor|doctor|ph\.?d)\b/i.test(text)) return 'associate';
  const t = text.toLowerCase().replace(/[’']/g, '');
  return LEVELS.find(([, re]) => re.test(t))?.[0] ?? '';
}

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** A month's number (1-12) in "March", "Mar", "03" or "3"; 0 when it is not a month. */
function monthOf(s: string): number {
  const t = s.trim().toLowerCase();
  if (/^(0?[1-9]|1[0-2])$/.test(t)) return Number(t);
  // The whole name or its usual short form: "Junior" is not June, "Marketing" not March (#443).
  const w = t.replace(/\.$/, '');
  return MONTH_NAMES.findIndex((m) => m === w || m.slice(0, 3) === w || (m === 'september' && w === 'sept')) + 1;
}

const WORD_NUMS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5',
  six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
};

function parseNums(text: string): number[] {
  const expanded = text.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/gi, (w) => WORD_NUMS[w.toLowerCase()] ?? w);
  const out: number[] = [];
  for (const m of expanded.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(k)?/gi)) {
    const n = Number(m[1]!.replace(/,/g, '')) * (m[2] ? 1000 : 1);
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

/** The option whose range ("3-5 years", "5+", "$120,000 - $150,000", "Less than 1 year") holds the number in value. */
function rangeOption(options: Option[], value: string, purpose: FieldPurpose | null = null): Option | null {
  const isGpa = purpose === 'gpa' || purpose === 'edu_gpa';
  const stripScale = (s: string) => (isGpa ? s.replace(/\s*\/\s*\d+(?:\.\d+)?/g, '') : s);
  const n = parseNums(stripScale(value))[0] ?? NaN;
  if (!Number.isFinite(n)) return null;
  // No years: the option that says so ("None - I am a new grad.") before a "0 - 1 years" range (#306).
  if (n === 0) {
    const none = options.find((o) => /^(none|no experience)\b|\bnew grad/i.test(o.label.trim()));
    if (none) return none;
  }
  let lower: Option | null = null;
  let lowerHi = -Infinity;
  let bestPlus: Option | null = null;
  let bestPlusFloor = -Infinity;
  let anyNumeric = false;
  for (const o of options) {
    const t = stripScale(o.label.toLowerCase());
    const nums = parseNums(t);
    if (!nums.length) continue;
    anyNumeric = true;
    if (/less than|under|fewer than|</.test(t) && n < nums[0]!) return o;
    if (/up to|or less|at most/.test(t) && n <= nums[0]!) return o;
    if (/more than|over|above|>/.test(t) && nums.length === 1) {
      if (n > nums[0]! && nums[0]! > bestPlusFloor) {
        bestPlusFloor = nums[0]!;
        bestPlus = o;
      }
      continue;
    }
    if (/\+|or more|at least|plus/.test(t) && nums.length === 1) {
      if (n >= nums[0]! && nums[0]! > bestPlusFloor) {
        bestPlusFloor = nums[0]!;
        bestPlus = o;
      }
      continue;
    }
    if (nums.length >= 2) {
      if (n >= nums[0]! && n <= nums[1]!) return o;
      if (nums[1]! < n && nums[1]! > lowerHi) {
        lowerHi = nums[1]!;
        lower = o;
      }
    } else if (nums.length === 1 && !/less|under|more|over|up to|at most|\+/.test(t)) {
      if (n === nums[0]) return o;
      if (nums[0]! < n && nums[0]! > lowerHi) {
        lowerHi = nums[0]!;
        lower = o;
      }
    }
  }
  // Highest matching open-ended threshold ("5+" beats "1+" for n=5), else nearest lower range.
  if (bestPlus || lower) return bestPlus ?? lower;
  // Seniority-tier fallback for years_experience when the dropdown has no numeric ranges.
  if (!anyNumeric && purpose === 'years_experience') {
    const tier = n <= 1 ? /\b(entry|junior|new grad|intern)\b/i : n <= 5 ? /\b(mid[- ]?level|intermediate|associate)\b/i : /\b(senior|lead|principal|staff)\b/i;
    return options.find((o) => tier.test(o.label)) ?? null;
  }
  return null;
}

/** The option for the same place: its city first, then the state/province/country by code or name ("Dallas, TX" is "Dallas, Texas, United States"). */
function samePlace(real: Option[], value: string): Option | null {
  const parts = value.split(',').map((p) => p.trim()).filter(Boolean);
  const city = parts[0] ?? '';
  if (!city) return null;
  const c = norm(city);
  const partSets: Set<string>[] = [];
  for (const part of parts.slice(1)) {
    const pNorm = norm(part);
    if (!pNorm) continue;
    const set = new Set<string>([pNorm]);
    const up = part.toUpperCase();
    if (US_STATES[up]) set.add(norm(US_STATES[up]));
    if (CA_PROVINCES[up]) set.add(norm(CA_PROVINCES[up]));
    // Bidirectional: full US state / Canadian province name -> 2-letter code.
    for (const [abbr, full] of [...Object.entries(US_STATES), ...Object.entries(CA_PROVINCES)]) {
      if (norm(full) === pNorm) set.add(abbr.toLowerCase());
    }
    for (const alias of countryAliases(part)) set.add(alias);
    partSets.push(set);
  }
  const inCity = real.filter((o) => norm(o.label) === c || norm(o.label).startsWith(`${c} `));
  if (!partSets.length) return inCity[0] ?? null;
  // Require the primary region (state/province, partSets[0]) to match when present so "Windsor, ON, Canada" never picks "Windsor, Nova Scotia, Canada".
  const primary = [...partSets[0]!];
  const byPrimary = inCity.find((o) => {
    const rest = ` ${norm(o.label).slice(c.length)} `;
    return primary.some((n) => rest.includes(` ${n} `));
  });
  if (byPrimary) return byPrimary;
  if (partSets.length > 1) return null;
  return null;
}

/**
 * The suggestion that is this address: same house number and same town.
 * Streets repeat from town to town and country to country, and "St" and
 * "Street" read the same, so the street's name settles nothing.
 */
function sameAddress(real: Option[], value: string): Option | null {
  const parts = value.split(',').map((p) => p.trim()).filter(Boolean);
  const street = parts[0] ?? '';
  const house = /^\d+\b/.exec(street)?.[0];
  if (!house) return samePlace(real, value);
  // Skip apartment/unit parts ("123 Main St, Apt 4, Arlington, TX") to find the city token.
  const towns = parts.slice(1).map((p) => norm(p)).filter((t) => t.length >= 2 && !/^(apt|unit|ste|suite|fl|floor|#)\b/.test(t) && !/^\d{5}/.test(t));
  if (!towns.length) return null;
  return real.find((o) => {
    const ol = norm(o.label);
    return ol.startsWith(`${house} `) && towns.some((t) => ` ${ol} `.includes(` ${t} `));
  }) ?? null;
}

// Lists of names (schools, majors, employers) word the same name differently: "The University of Texas at Dallas".
const NAMED = new Set<FieldPurpose>(['school', 'edu_school', 'major', 'edu_major', 'current_company', 'exp_company', 'how_heard']);
// Proper names: the option must name the same school, subject or employer, never a namesake with more
// words ("State University" is not "Adams State University"). No match leaves it to the person.
// How people shorten schools, and what a bare name with several campuses means: the
// names school lists use (Greenhouse's: "University of Texas - Austin"), #307.
const SCHOOL_NAMES: [RegExp, string][] = [
  [/^ut[ -]austin$|^utexas$/, 'University of Texas at Austin'],
  [/^ut[ -]dallas$|^utd$/, 'University of Texas at Dallas'],
  [/^ut[ -]arlington$|^uta$/, 'University of Texas at Arlington'],
  [/^ut[ -]san antonio$|^utsa$/, 'University of Texas at San Antonio'],
  [/^ucla$|^uc los angeles$/, 'University of California at Los Angeles'],
  [/^ucsd$|^uc san diego$/, 'University of California at San Diego'],
  [/^ucsb$|^uc santa barbara$/, 'University of California at Santa Barbara'],
  [/^uci$|^uc irvine$/, 'University of California at Irvine'],
  [/^ucd$|^uc davis$/, 'University of California at Davis'],
  [/^uc berkeley$|^berkeley$|^cal$/, 'University of California at Berkeley'],
  [/^mit$/, 'Massachusetts Institute of Technology'],
  [/^caltech$/, 'California Institute of Technology'],
  [/^georgia tech$|^gatech$/, 'Georgia Institute of Technology'],
  [/^cmu$/, 'Carnegie Mellon University'],
  [/^uiuc$|^university of illinois$|^university of illinois urbana champaign$/, 'University of Illinois at Urbana-Champaign'],
  [/^usc$/, 'University of Southern California'],
  [/^nyu$/, 'New York University'],
  [/^upenn$|^penn$/, 'University of Pennsylvania'],
  [/^penn state( university)?$|^pennsylvania state university$/, 'Pennsylvania State University at University Park'],
  [/^umich$|^university of michigan$|^university of michigan ann arbor$/, 'University of Michigan at Ann Arbor'],
  [/^unc$|^unc chapel hill$|^university of north carolina$/, 'University of North Carolina at Chapel Hill'],
  [/^umd$|^university of maryland$/, 'University of Maryland at College Park'],
  [/^(the )?ohio state( university)?$|^osu$/, 'Ohio State University at Columbus'],
  [/^purdue( university)?$/, 'Purdue University at West Lafayette'],
  [/^uw madison$|^university of wisconsin$/, 'University of Wisconsin at Madison'],
  [/^texas a ?m( university)?$|^tamu$/, 'Texas A&M University at College Station'],
  [/^jhu$/, 'Johns Hopkins University'],
  [/^rutgers( university)?( new brunswick)?$/, 'Rutgers, the State University of New Jersey - New Brunswick'],
  [/^stony brook( university)?$|^suny stony brook$/, 'Stony Brook University - SUNY'],
  [/^gwu$/, 'George Washington University'],
  [/^asu$/, 'Arizona State University'],
];

/** The school's full name for a known short form ("UT Austin", "UCLA"); otherwise the name as written. */
export function schoolFullName(name: string): string {
  const key = norm(name.replace(/^the\s+/i, '').replace(/&/g, ' '));
  return SCHOOL_NAMES.find(([re]) => re.test(key))?.[1] ?? name;
}

export const FIELD_ALIASES: [string, string[]][] = [
  ['computer science', ['cs', 'comp sci', 'computing', 'computer sciences', 'computer and information science', 'computer and information sciences']],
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

export function expandMajor(raw: string): string[] {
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

const PROPER = new Set<FieldPurpose>(['school', 'edu_school', 'major', 'edu_major', 'current_company', 'exp_company']);
const FILLER = new Set(['the', 'of', 'at', 'in', 'and', 'for', 'a', 'an', 'university', 'college', 'school', 'institute', 'inc', 'llc', 'ltd', 'co', 'corp', 'corporation', 'company', 'main', 'campus']);
const KIND_WORDS = new Set(['university', 'college', 'institute', 'school']);
const foldWord = (w: string) => (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const nameWords = (s: string) => {
  // Preserve "A&M" -> "am", "A&T" -> "at", expand "St." -> "saint", "Mt." -> "mount", strip trailing ", TX" state codes, and deduplicate repeated city suffixes.
  const pre = s
    .replace(/,\s*[A-Z]{2}\s*$/g, '')
    .replace(/\b([a-z])\s*&\s*([a-z])\b/gi, '$1$2')
    .replace(/\bst\.?\s+/gi, 'saint ')
    .replace(/\bmt\.?\s+/gi, 'mount ');
  return [...new Set(norm(pre).replace(/\+/g, ' ').split(' ').filter((w) => w.length > 1 && !FILLER.has(w)).map(foldWord))];
};

/** Whether a field takes a proper name (school, subject, employer) that must match exactly. */
export const isProperName = (purpose: FieldPurpose | null) => !!purpose && PROPER.has(purpose);

const stripParens = (s: string) => s.replace(/\s*\([^)]*\)/g, ' ');

/** The option naming the same thing: every telling word of value, and the fewest others (none when two tie). */
function sameName(real: Option[], value: string, most = 2): Option | null {
  const wantRaw = nameWords(value);
  const wantBare = /\([^)]*\)/.test(value) ? nameWords(stripParens(value)) : wantRaw;
  if (!wantRaw.length && !wantBare.length) return null;
  let best: Option | null = null;
  let bestExtra = Infinity;
  let tie = false;
  // A university is not a college of the same place ("University of Texas" is not "Texas College").
  const kind = (t: string) => new Set(norm(t).split(' ').filter((w) => KIND_WORDS.has(w)));
  const wantKind = kind(value);
  for (const o of real) {
    const optKind = kind(o.label);
    if (wantKind.size && optKind.size && ![...wantKind].some((k) => optKind.has(k))) continue;
    const words = nameWords(o.label);
    const bare = /\([^)]*\)/.test(o.label) ? nameWords(stripParens(o.label)) : null;
    let extra = Infinity;
    if (wantRaw.length && wantRaw.every((w) => words.includes(w)) && words.length - wantRaw.length <= most) {
      extra = words.length - wantRaw.length;
    } else if (bare?.length && wantBare.length && wantBare.every((w) => bare.includes(w)) && bare.length - wantBare.length <= most) {
      // Parenthetical acronym/suffix ("University of Texas at Arlington (UTA)", "Computer Science (B.S.)"): slight penalty vs exact.
      extra = bare.length - wantBare.length + 0.5;
    } else if (wantBare.length && wantBare !== wantRaw && wantBare.every((w) => words.includes(w)) && words.length - wantBare.length <= most) {
      extra = words.length - wantBare.length + 0.5;
    }
    if (extra === Infinity) continue;
    if (extra < bestExtra) {
      best = o;
      bestExtra = extra;
      tie = false;
    } else if (extra === bestExtra) tie = true;
  }
  return tie ? null : best;
}

/** The option that means value by sense rather than wording (self-identification, degrees, months, ranges). */
function meaningOption(real: Option[], value: string, purpose: FieldPurpose | null): Option | null {
  const v = value.toLowerCase();
  let answers = real.filter((o) => !DECLINE.test(o.label));
  const rules = purpose ? MEANINGS[purpose] : undefined;
  // "I am a protected veteran" is never "I am not a protected veteran".
  if (rules && !NEGATED.test(norm(value)) && !/^(none|n a)$/.test(norm(value))) answers = answers.filter((o) => !NEGATED.test(norm(o.label)) || purpose === 'race' || purpose === 'gender');
  if (rules) {
    for (const [isValue, isOption] of rules) {
      if (!isValue.test(v)) continue;
      // The first meaning the value has is the only one: "I am not a protected veteran"
      // must never fall through to the option for "protected veteran".
      const hits = answers.filter((o) => isOption.test(o.label.toLowerCase().trim()));
      // UK-style lists split a group into backgrounds ("Asian or Asian British: Bangladeshi",
      // "...: Indian"): "Asian" names none of them, so the user picks (#407).
      if (purpose === 'race' && hits.length > 1) {
        const broad = hits.filter((o) => !/[:–—]|\s-\s/.test(o.label));
        return broad.length === 1 ? broad[0]! : null;
      }
      return hits[0] ?? null;
    }
  }
  if (purpose === 'degree' || purpose === 'edu_degree') {
    const level = degreeLevel(value) || ({ "high school": 'high_school' } as Record<string, string>)[v] || '';
    if (level) {
      const sameLevel = answers.filter((o) => degreeLevel(o.label) === level);
      if (sameLevel.length) return sameDegree(sameLevel, value);
    }
  }
  // Numbers in ranges first: "6" years is not June, whatever "1 - 4 years" looks like as a month (#306).
  if (purpose === 'years_experience' || purpose === 'gpa' || purpose === 'edu_gpa' || purpose === 'salary_expectation') return rangeOption(answers, value, purpose);
  const month = monthOf(value);
  if (month && answers.some((o) => monthOf(o.label) || monthOf(o.value))) {
    return answers.find((o) => monthOf(o.label) === month || monthOf(o.value) === month) ?? null;
  }
  return null;
}

// On normalized text, where "don't" reads "don t".
const NEGATED = /\b(not|no|never|cannot|nicht|nein|non|nee|niet|geen)\b|n t\b/;
const YES_OPTION = /^(yes|ja|oui|si)\b/;
const NO_OPTION = /^(no|nein|non|nee)\b/;

/** A dropdown's prompt ("Select...", "Choose one", "-- Please select --"), not an answer ("Choose not to disclose" is one). */
export function isPlaceholderOption(label: string): boolean {
  return /^(-{2,}.*|-\s*none\s*-|(please )?(select|choose|pick)( one| an? (option|answer|item)| your answer| from the list)?\s*(\.{3}|…|:)?\s*(-{2,})?|bitte w[aä]hlen|ausw[aä]hlen|veuillez s[eé]lectionner|s[eé]lectionner|seleccionar|seleccione|selecteer|kies|month|year|day)$/i.test(label.trim());
}

// Veteran status in three states (see shared/selfId.ts). An option that says the person is a
// veteran ("I am a veteran, but not a protected veteran") is never "not a veteran": Workday
// tenants often list it first.
const SAYS_VETERAN = /\bi am a veteran|\bveteran,? but\b|\bnon.?protected veteran|\bidentify as a (non.?)?protected veteran|\bactive duty\b|\bdisabled veteran|\brecently separated|\bservice medal|\bwartime/;
const NOT_VETERAN = /\bnot a veteran\b|\bi am not a veteran|\bnever served|\bhave not served|\bno military service|^no\b|^none\b/;
const PROTECTED = /\bidentify as (one or more|a protected)|^(i am a )?protected veteran\b|\bclassifications of protected veteran|^yes\b|disabled veteran|recently separated|active duty wartime|service medal/;

/** The veteran option for a stored status, or null when no option means it. */
export function veteranOption(options: Option[], status: string): Option | null {
  const labelOf = (o: Option) => norm(o.label);
  const answers = options.filter((o) => !DECLINE.test(o.label));
  const s = norm(status);
  // An option's own words (a value already matched once, then filled).
  const same = options.find((o) => labelOf(o) === s || norm(o.value) === s);
  if (same) return same;
  if (s === 'decline' || DECLINE.test(status)) return options.find((o) => DECLINE.test(o.label)) ?? null;
  if (/^(i am )?not a (protected )?veteran$|^no$/.test(s)) {
    // Not a veteran at all: an option saying so, else the one that only denies being a protected
    // veteran (true of anyone who never served), else a bare "No". Never one that says "I am a veteran".
    return answers.find((o) => NOT_VETERAN.test(labelOf(o)) && !SAYS_VETERAN.test(labelOf(o)))
      ?? answers.find((o) => /\bnot a protected veteran\b/.test(labelOf(o)) && !SAYS_VETERAN.test(labelOf(o)))
      ?? null;
  }
  const yes = answers.length === 2 ? answers.find((o) => /^yes\b/.test(labelOf(o))) : undefined;
  if (/veteran,? but|not protected|non.?protected/.test(s)) {
    // "Are you a veteran?" Yes / No: a veteran is one, protected or not.
    if (yes) return yes;
    return answers.find((o) => /\bveteran,? (but|not protected)\b|\bnon.?protected veteran|\bidentify as a non.?protected/.test(labelOf(o)))
      ?? answers.find((o) => /\bnot a protected veteran\b/.test(labelOf(o)) && !NOT_VETERAN.test(labelOf(o).replace(/not a protected veteran/, '')))
      ?? null;
  }
  if (/protected veteran|^yes$/.test(s)) {
    if (yes) return yes;
    return answers.find((o) => PROTECTED.test(labelOf(o)) && !/\bnot\b|\bnon.?protected|veteran,? but/.test(labelOf(o))) ?? null;
  }
  return null;
}

const RIGHTS = new Set<FieldPurpose>(['authorized_to_work', 'needs_sponsorship']);

/** Picks the option that means value (or its first alternative that fits), or null. */
export function matchOption(options: Option[], value: string, purpose: FieldPurpose | null, expanded = false): Option | null {
  const alts = alternatives(value);
  if (alts.length > 1) {
    for (const [i, alt] of alts.entries()) {
      // The city alone, tried after "Arlington, TX", fits a list of cities, never another state's Arlington (#443).
      const bare = !alt.includes(',') && alts.slice(0, i).some((a) => a.includes(',') && norm(a.split(',')[0]!) === norm(alt));
      // Asked whether they may work here, with a list of visas and statuses to pick from: theirs, tried after a plain yes or no.
      const about = purpose && RIGHTS.has(purpose) && !/^(yes|no)$/i.test(alt) ? 'visa_status' : purpose;
      const hit = matchOption(bare ? options.filter((o) => !o.label.includes(',')) : options, alt, about);
      if (hit) return hit;
    }
    return null;
  }
  const real = options.filter((o) => norm(o.label) !== '' && !isPlaceholderOption(o.label));
  if (!value) return null;
  // A place's fallback, the state or country alone ("Texas"), is that place itself, never
  // a town named after it ("Texas City, Texas") (#406).
  if (purpose === 'location' && !value.includes(',')) {
    const v = norm(value);
    return real.find((o) => norm(o.label.split(',')[0] ?? '') === v) ?? null;
  }
  // The school as written first ("Texas A&M University" may be in the list as is), then its full name.
  if (!expanded && (purpose === 'school' || purpose === 'edu_school')) {
    const full = schoolFullName(value);
    if (full !== value) return matchOption(options, value, purpose, true) ?? matchOption(options, full, purpose, true);
  }
  if (purpose === 'veteran') return veteranOption(real, value);
  const v = norm(value);
  if (v === 'decline' || (purpose && SELF_ID.has(purpose) && DECLINE.test(value))) return real.find((o) => DECLINE.test(o.label)) ?? null;
  // "I identify as: Cisgender / Transgender": no is cisgender (#409).
  if (purpose === 'transgender' && (v === 'yes' || v === 'no')) {
    const word = v === 'yes' ? /^(i am |i identify as )?trans(gender)?\b/ : /^(i am |i identify as )?cis(gender)?\b/;
    const hit = real.find((o) => word.test(norm(o.label)));
    if (hit) return hit;
  }
  if (v === 'yes' || v === 'no') {
    const answers = real.filter((o) => !DECLINE.test(o.label));
    const wordRe = v === 'yes' ? YES_OPTION : NO_OPTION;
    const direct = answers.filter((o) => wordRe.test(norm(o.label)));
    // Several ways of saying yes ("Yes, I live nearby", "Yes, I would relocate"): which one takes more than a yes.
    if (direct.length > 1) return null;
    if (direct[0]) return direct[0];
    // "I am authorized..." / "I am not authorized...": the one without a negation means yes.
    if (answers.length === 2) {
      const neg = answers.map((o) => NEGATED.test(norm(o.label)));
      if (neg[0] !== neg[1]) return answers[neg.indexOf(v === 'no')] ?? null;
    }
    // Several ways of saying yes and one of saying no ("I currently work at Acme", "I previously
    // worked at Acme", "I have never worked at Acme"): a no is that one. A yes still needs the person.
    if (v === 'no') {
      // Needing no sponsor is not "I am not authorized to work".
      const negs = answers.filter((o) => NEGATED.test(norm(o.label)) && !(purpose === 'needs_sponsorship' && /\bnot (currently |legally |yet )?(authori[sz]ed|eligible)/.test(norm(o.label))));
      if (negs.length === 1 && answers.length > 2) return negs[0]!;
    }
    return null;
  }
  // "Where did you hear about us?" semantic synonyms: "Company Site" / "Company Website" matches "Career Page", etc.
  // Never fall through to generic whole-word matching on a referral option ("Know Someone at the Company") when howHeardOption returns null.
  if (purpose === 'how_heard') {
    return howHeardOption(real, value);
  }
  const wanted = new Set([v]);
  if (purpose === 'country' || purpose === 'phone_code') {
    if (US_NAMES.includes(v)) US_NAMES.forEach((n) => wanted.add(norm(n)));
    for (const alias of countryAliases(value)) wanted.add(alias);
  }
  if (purpose === 'phone_code') {
    const phoneHit = phoneCodeOption(real, value, wanted);
    if (phoneHit) return phoneHit;
    // Never fall through to generic `o.value` matching for phone_code (which would pick "American Samoa +1" for "+1").
    return null;
  }
  if (purpose === 'state') {
    const up = value.trim().toUpperCase();
    const region = US_STATES[up] ?? CA_PROVINCES[up];
    if (region) wanted.add(norm(region));
    for (const [abbr, name] of [...Object.entries(US_STATES), ...Object.entries(CA_PROVINCES)]) {
      if (norm(name) === v) wanted.add(abbr.toLowerCase());
    }
    // Match exact state label, option value, or dash/parenthetical segments ("VA - Virginia", "Virginia (VA)") without matching "WV - West Virginia" for "VA".
    const stateHit = real.find((o) => {
      if (wanted.has(norm(o.label)) || wanted.has(norm(o.value))) return true;
      const parts = o.label.split(/\s*[-–—|()/]+\s*/).map((p) => norm(p)).filter(Boolean);
      return parts.some((p) => wanted.has(p));
    });
    if (stateHit) return stateHit;
  }
  // A number of years or a GPA is matched by what the option says: its value may be its position ("3" is the fourth option, #306).
  const byLabel = purpose === 'years_experience' || purpose === 'gpa' || purpose === 'edu_gpa' || purpose === 'salary_expectation';
  const exact = real.find((o) => wanted.has(norm(o.label)) || (!byLabel && wanted.has(norm(o.value))));
  if (exact) return exact;
  if (purpose === 'address') return sameAddress(real, value);
  if (purpose === 'location' || purpose === 'city') {
    const place = samePlace(real, value);
    if (place) return place;
    // "Arlington, TX" is never "Arlington, VA", nor "York, PA" "Yorktown" (#443).
    if (value.includes(',')) return null;
  }
  const meant = meaningOption(real, value, purpose);
  if (meant) return meant;
  // The wording rules below take "Active Top Secret" for "Secret".
  if (purpose === 'security_clearance' && /\bsecret\b|\bsci\b/i.test(value)) return null;
  if (purpose === 'major' || purpose === 'edu_major') {
    const directMajor = sameName(real, value, 0);
    if (directMajor) return directMajor;
    for (const alt of expandMajor(value)) {
      if (alt === v) continue;
      const hit = real.find((o) => norm(o.label) === alt) ?? sameName(real, alt, 0);
      if (hit) return hit;
    }
    return null;
  }
  if (purpose === 'school' || purpose === 'edu_school') {
    const hit = sameName(real, value, 0);
    if (hit) return hit;
    // Reverse alias check: full name ("University of Texas at Arlington") vs short option ("UT Arlington").
    const fullWant = norm(schoolFullName(value));
    return real.find((o) => norm(schoolFullName(o.label)) === fullWant) ?? null;
  }
  if (purpose && PROPER.has(purpose)) return sameName(real, value, 0);
  // Self-identification is what the person said or nothing: "Asian" never becomes "East Asian".
  if (purpose && SELF_ID.has(purpose)) return null;
  return (
    real.find((o) => [...wanted].some((w) => w.length > 2 && norm(o.label).startsWith(w))) ??
    (purpose && NAMED.has(purpose) ? sameName(real, value) : null) ??
    // A whole-word match ("Computer Science" in "B.S. Computer Science", "US" in "+1 (US)"), never inside a word ("male" in "female").
    real.find((o) => [...wanted].some((w) => w.length > 3 && new RegExp(`(^| )${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`).test(norm(o.label)))) ??
    null
  );
}

/** Semantic families for "How did you hear about this job?" so "Company Site" matches "Career Page", "<Company> Website", etc. */
const REFERRAL_TRAP = /\b(know someone|referred|referral|employee|friend|colleague|word of mouth)\b/i;
const HOW_HEARD_FAMILIES: { id: string; match: RegExp; prefer?: RegExp; exclude?: RegExp }[] = [
  {
    id: 'company_site',
    match: /\b(company|corporate|employer|our|official)\b.{0,20}\b(web ?site|site|careers?|page|portal)\b|\bcareers? (page|site|portal|web ?site)\b|\bdirect(ly)?( apply| application)?\b|^[a-z0-9][a-z0-9 &'.-]{1,30} (web ?site|careers?( page| site)?)$|^web ?site$|^careers?$|^company$/i,
    prefer: /\b(company|corporate|careers?) (web ?site|site|page|portal)\b/i,
    exclude: REFERRAL_TRAP,
  },
  {
    id: 'linkedin',
    match: /\blinked ?in\b/i,
  },
  {
    id: 'job_board',
    match: /\b(job ?board|online job|job ?site|job ?search|job ?portal|wera|indeed|glassdoor|ziprecruiter|monster|builtin|wellfound|angellist|handshake|dice|otta|simplify|jobright|simplyhired|careerbuilder)\b/i,
    prefer: /\b(job ?board|online job|other job ?board)\b/i,
  },
  {
    id: 'social_media',
    match: /\b(social media|social network|twitter|facebook|instagram|tiktok|youtube|reddit)\b/i,
  },
  {
    id: 'referral',
    match: /\b(referral|referred|employee referral|friend|colleague|word of mouth|know someone)\b/i,
  },
  {
    id: 'recruiter',
    match: /\b(recruiter|recruiting|headhunter|agency|sourcer|staffing|outreach)\b/i,
  },
  {
    id: 'event',
    match: /\b(event|conference|career fair|job fair|university|campus|college|hackathon|meetup|webinar)\b/i,
  },
];

function howHeardOption(real: Option[], value: string): Option | null {
  const v = norm(value);
  // Exact match always wins first.
  const exact = real.find((o) => norm(o.label) === v || norm(o.value) === v);
  if (exact) return exact;
  // "A recruiter contacted me (LinkedIn message)" is a recruiter's doing, not where the person looked.
  if (!/recruit|contact/i.test(value)) real = real.filter((o) => !/recruiter|contacted (me|you)|reached out/i.test(o.label));
  const fam = HOW_HEARD_FAMILIES.find((f) => f.match.test(value) && (!f.exclude || !f.exclude.test(value)));
  if (fam) {
    const candidates = real.filter((o) => fam.match.test(o.label) && (!fam.exclude || !fam.exclude.test(o.label)));
    if (candidates.length) {
      // Prefer an option in the family that actually contains the user's specific source ("Indeed" -> "Indeed.com" over "Glassdoor").
      const specific = v.length >= 3 ? candidates.find((o) => norm(o.label).includes(v)) : undefined;
      if (specific) return specific;
      if (fam.prefer) {
        const preferred = candidates.find((o) => fam.prefer!.test(o.label));
        if (preferred) return preferred;
      }
      return candidates[0]!;
    }
    // LinkedIn -> Social Media fallback if LinkedIn is not listed explicitly.
    if (fam.id === 'linkedin') {
      const social = real.find((o) => /\bsocial media\b|\bsocial network\b/i.test(o.label));
      if (social) return social;
    }
    // Company site / job board -> Online / Internet fallback before "Other".
    if (fam.id === 'company_site' || fam.id === 'job_board') {
      const online = real.find((o) => /\b(online|internet|web search|search engine)\b/i.test(o.label) && !REFERRAL_TRAP.test(o.label));
      if (online) return online;
    }
  }
  // If the specific source (e.g. "Wera" or "Company Website") is absent, prefer "Other" over leaving blank.
  return real.find((o) => /^other\b/i.test(o.label.trim())) ?? null;
}

/**
 * Matches a phone country-code dropdown option without ever picking a wrong
 * NANP territory like "American Samoa +1" when the user wants United States (+1),
 * and without switching Canadian +1 numbers to United States.
 */
function phoneCodeOption(real: Option[], value: string, wanted: Set<string>): Option | null {
  const rawTrim = value.trim();
  const plusMatch = /\+\d{1,4}\b/.exec(rawTrim);
  const rawPlus = plusMatch?.[0] ?? '';
  const namePart = rawTrim.replace(/\+\d{1,4}\b/, '').trim();
  const v = norm(namePart || rawTrim);
  const plusCodes = new Set<string>();
  if (rawPlus) plusCodes.add(rawPlus);
  if (namePart) {
    wanted.add(v);
    if (US_NAMES.includes(v)) US_NAMES.forEach((n) => wanted.add(norm(n)));
    for (const alias of countryAliases(namePart)) wanted.add(alias);
  }
  if (US_NAMES.includes(v)) plusCodes.add('+1');
  // Bare "+1" with NO country name defaults to United States rather than alphabetical "American Samoa +1".
  if (rawPlus === '+1' && !namePart) US_NAMES.forEach((n) => wanted.add(norm(n)));

  const names = [...wanted].filter((w) => !/^\+?\d{1,4}$/.test(w) && w.length >= 2);
  const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasCode = (label: string, code: string) => {
    const digits = code.replace(/^\+/, '');
    return new RegExp(`(?:^|[^\\d])(?:\\+${digits}|\\(${digits}\\)|\\s${digits}$)(?:$|[^\\d])`).test(label.trim());
  };
  const isTerritory = (label: string) => /minor outlying|virgin islands|samoa|british indian ocean/i.test(label);
  const hasName = (label: string, name: string) => !isTerritory(label) && new RegExp(`(^| )${escapeRe(name)}( |$)`).test(norm(label));

  // 1. Both country name/alias AND calling code in label ("United States +1", "United States (+1)", "USA (1)").
  if (plusCodes.size && names.length) {
    const both = real.find((o) => [...plusCodes].some((c) => hasCode(o.label, c)) && names.some((n) => hasName(o.label, n)));
    if (both) return both;
  }
  // 2. Exact country ISO code on option value (e.g. value="US" or "USA") when not a conflicting territory.
  if (names.length) {
    const byIso = real.find((o) => !isTerritory(o.label) && names.some((n) => norm(o.value) === n && n.length <= 3));
    if (byIso) return byIso;
  }
  // 3. Country name/alias in label ("United States", "United Kingdom").
  if (names.length) {
    const byExactName = real.find((o) => !isTerritory(o.label) && names.includes(norm(o.label)));
    if (byExactName) return byExactName;
    const byName = real.find((o) => names.some((n) => hasName(o.label, n)));
    if (byName) return byName;
  }
  // 4. Label is purely the calling code ("+1", "+44") with no country name.
  if (plusCodes.size) {
    const pureCode = real.find((o) => [...plusCodes].some((c) => o.label.trim() === c || o.label.trim() === c.slice(1)));
    if (pureCode) return pureCode;
    // 5. Unique non-shared calling code (e.g. +254, +91): only match if exactly 1 option has that code.
    const codeHits = real.filter((o) => [...plusCodes].some((c) => hasCode(o.label, c)));
    if (codeHits.length === 1) return codeHits[0]!;
  }
  return null;
}

/** What to type into a searchable dropdown so the right option shows: full names, not codes. */
export function searchText(value: string, purpose: FieldPurpose | null): string {
  value = firstChoice(value);
  const v = norm(value);
  if (v === 'decline') return '';
  if (v === 'yes' || v === 'no') return v === 'yes' ? 'Yes' : 'No';
  if (purpose === 'state') {
    const up = value.trim().toUpperCase();
    if (US_STATES[up]) return US_STATES[up];
    if (CA_PROVINCES[up]) return CA_PROVINCES[up];
  }
  // Place searches find "Dallas" more often than "Dallas, TX".
  if (purpose === 'location' || purpose === 'city') return value.split(',')[0]!.trim();
  if ((purpose === 'country' || purpose === 'phone_code') && US_NAMES.includes(v)) return 'United States';
  return value;
}
