// Applying again (#274): the person's recent applications at a company,
// matched by name the way Wera's server does it, so a repost of a role
// they already applied to (another board, another city) is caught before
// they fill it again.

export interface CompanyApplication {
  job_id: number;
  title: string;
  status: string;
  applied_at: string | null;
  url: string;
  same_role: boolean;
  company?: string;
}

const nonWord = /[^a-z0-9+#]+/g;
const SUFFIX = /\b(the|inc|incorporated|llc|ltd|limited|corp|corporation|co|company|plc|gmbh|sa|ag)\b/g;
const LOCATION = /\s*(\(.*?\)|\[.*?\]|[-–|,]\s*(remote|hybrid|on-?site|[A-Z][a-zA-Z .]+,\s*[A-Z]{2}|[A-Z][a-z]+( [A-Z][a-z]+)?)\s*$)/;

/** A company name reduced to what tells companies apart: "Acme, Inc." and "ACME" match. */
export function companyKey(name: string): string {
  return name.toLowerCase().replace(nonWord, ' ').replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();
}

/** A job title without its location or level tags: "Data Analyst - Austin, TX" is "data analyst". */
export function titleKey(title: string): string {
  let t = title;
  for (let i = 0; i < 3; i++) {
    const next = t.replace(LOCATION, '');
    if (next === t) break;
    t = next;
  }
  return t.toLowerCase().replace(nonWord, ' ').replace(/\s+/g, ' ').trim();
}

/** For a card: of all recent applications, those at its company, with same_role for its title. */
export function historyFor(all: CompanyApplication[], company: string, title: string): CompanyApplication[] {
  const key = companyKey(company);
  const want = titleKey(title);
  if (!key) return [];
  return all.filter((a) => a.company && companyKey(a.company) === key).map((a) => ({ ...a, same_role: !!want && titleKey(a.title) === want }));
}
