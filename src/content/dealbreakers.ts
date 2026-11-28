// Dealbreakers before filling (#273): what the posting says that rules
// the person out by their own details (sponsorship, clearance or
// citizenship, onsite or relocation, years far beyond theirs), with the
// posting's own sentence. Plain text checks, no AI: it runs the moment
// the panel opens, on postings Wera hasn't saved too.
import type { Applicant, Profile } from '../shared/types';
import { yearsAsked, yearsWorked } from './derived';

export type DealbreakerKind = 'sponsorship' | 'clearance' | 'citizenship' | 'onsite' | 'relocation' | 'years';

export interface Dealbreaker {
  kind: DealbreakerKind;
  /** What it means for this person, as the panel says it. */
  why: string;
  /** The posting's sentence that says so. */
  quote: string;
}

const NO_SPONSOR = /\b(no|not|unable to|cannot|can't|will not|won't|does not|do not|doesn't|don't)\b[^.]{0,40}\bsponsor|\bsponsorship\b[^.]{0,30}\b(is not|isn't|not)\b[^.]{0,15}\b(available|offered|provided|possible)|\bwithout (the need for |requiring )?(current or future )?(visa |employment )?sponsorship\b|\bnot eligible for (visa )?sponsorship/i;
const CLEARANCE = /\b(active|current|existing)?\s*(top secret|ts\s*\/\s*sci|secret|public trust)\b[^.]{0,30}\bclearance\b[^.]{0,30}\b(required|is required|must|needed)|\bmust (be able to )?(obtain|hold|have|possess|maintain)[^.]{0,20}\b(security )?clearance\b|\bclearance (is )?required\b/i;
const CITIZEN = /\b(u\.?s\.?|united states) citizenship (is )?(required|mandatory)|\bmust be (a )?(u\.?s\.?|united states) citizens?\b|\bonly (u\.?s\.?|united states) citizens\b/i;
const ONSITE = /\b(five|5|four|4) days? (a|per|each) week\b[^.]{0,25}\b(in|at|on)[- ](the |our )?(office|site)|\b(fully|100%|entirely) (on[- ]?site|in[- ]office)\b|\bthis (role|position|job) is (fully )?(on[- ]?site|in[- ]office)\b|\b(not|no) (a )?remote\b|\bremote work is not\b|\bmust (be able to )?(work|report) (on[- ]?site|in (the|our) office)/i;
const RELOCATE = /\b(must|required to|need to|willing to) relocate\b|\brelocation (is )?required\b/i;

/** The posting's sentences, trimmed for quoting. */
function sentences(text: string): string[] {
  return text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z])|\s*[•·]\s*|\n+/).map((s) => s.trim()).filter((s) => s.length > 8 && s.length < 400);
}

const yes = (v: string | undefined) => /^(yes|y|true)$/i.test((v ?? '').trim());
const no = (v: string | undefined) => /^(no|n|false)$/i.test((v ?? '').trim());
const hasClearance = (v: string | undefined) => !!v && !/^(none|no|n\/a|)$/i.test(v.trim());

/** What in the posting rules this person out, by their own details. Nothing when their details don't say. */
export function dealbreakers(text: string, a: Partial<Applicant & Profile>): Dealbreaker[] {
  const out: Dealbreaker[] = [];
  const found = (kind: DealbreakerKind, why: string, re: RegExp) => {
    if (out.some((d) => d.kind === kind)) return;
    const quote = sentences(text).find((s) => re.test(s));
    if (quote) out.push({ kind, why, quote });
  };
  if (yes(a.needs_sponsorship)) {
    found('sponsorship', "It doesn't sponsor visas, and you need sponsorship", NO_SPONSOR);
    found('citizenship', 'It asks for US citizenship', CITIZEN);
  }
  if (!hasClearance(a.security_clearance)) found('clearance', 'It asks for a security clearance, and your details list none', CLEARANCE);
  if ((a.work_preference ?? '').toLowerCase() === 'remote') found('onsite', 'It is on-site, and you want remote work', ONSITE);
  if (no(a.willing_to_relocate)) found('relocation', "It asks you to relocate, and you said you won't", RELOCATE);
  const have = yearsWorked(a as Profile);
  if (have != null) {
    const quote = sentences(text).find((s) => {
      const asked = yearsAsked(s);
      return asked != null && asked >= have + 3 && /\b(required|minimum|at least|must|need)\b/i.test(s);
    });
    if (quote) out.push({ kind: 'years', why: `It asks for ${yearsAsked(quote)}+ years, and you have ${have}`, quote });
  }
  return out;
}
