// Places as forms name them: US states by code or name, countries by
// name, short name or the word for their people ("a Singapore citizen",
// "a Canadian citizen"), and the United States under all its names.

export const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  PR: 'Puerto Rico', GU: 'Guam', VI: 'U.S. Virgin Islands', AS: 'American Samoa', MP: 'Northern Mariana Islands',
};

export const CA_PROVINCES: Record<string, string> = {
  AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick', NL: 'Newfoundland and Labrador',
  NS: 'Nova Scotia', NT: 'Northwest Territories', NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island',
  QC: 'Quebec', SK: 'Saskatchewan', YT: 'Yukon',
};

/** The United States under the names forms use (normalized: lowercase, no punctuation). */
export const US_NAMES = ['united states', 'united states of america', 'usa', 'us', 'u s', 'u s a', 'america'];

export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+]+/g, ' ').trim();

/** "TX" -> "Texas", "ON" -> "Ontario" (other values as they are). */
export const stateName = (s: string) => {
  const up = s.trim().toUpperCase();
  return US_STATES[up] ?? CA_PROVINCES[up] ?? s.trim();
};

// Countries a form may name, each with its other names, ISO-2 code, and its people's word.
const COUNTRIES: [string, string[]][] = [
  ['United States', ['united states of america', 'usa', 'u s a', 'u s', 'us', 'america', 'american']],
  ['Canada', ['ca', 'canadian']], ['Mexico', ['mx', 'mexican']], ['United Kingdom', ['uk', 'gb', 'u k', 'great britain', 'britain', 'british', 'england']],
  ['Ireland', ['ie', 'irish']], ['Germany', ['de', 'german']], ['France', ['fr', 'french']], ['Spain', ['es', 'spanish']], ['Portugal', ['pt', 'portuguese']],
  ['Italy', ['it', 'italian']], ['Netherlands', ['nl', 'the netherlands', 'holland', 'dutch']], ['Belgium', ['be', 'belgian']], ['Switzerland', ['ch', 'swiss']],
  ['Austria', ['at', 'austrian']], ['Sweden', ['se', 'swedish']], ['Norway', ['no', 'norwegian']], ['Denmark', ['dk', 'danish']], ['Finland', ['fi', 'finnish']],
  ['Poland', ['pl', 'polish']], ['Czech Republic', ['cz', 'czechia', 'czech']], ['Romania', ['ro', 'romanian']], ['Bulgaria', ['bg', 'bulgarian']],
  ['Greece', ['gr', 'greek']], ['Turkey', ['tr', 'turkish', 'turkiye']], ['Israel', ['il', 'israeli']], ['United Arab Emirates', ['ae', 'uae', 'emirati']],
  ['Saudi Arabia', ['sa', 'saudi']], ['India', ['in', 'indian']], ['Pakistan', ['pk', 'pakistani']], ['Bangladesh', ['bd', 'bangladeshi']],
  ['China', ['cn', 'chinese']], ['Hong Kong', ['hk']], ['Taiwan', ['tw', 'taiwanese']], ['Japan', ['jp', 'japanese']], ['South Korea', ['kr', 'korea', 'korean']],
  ['Singapore', ['sg', 'singaporean']], ['Malaysia', ['my', 'malaysian']], ['Indonesia', ['id', 'indonesian']], ['Philippines', ['ph', 'filipino']],
  ['Vietnam', ['vn', 'vietnamese']], ['Thailand', ['th', 'thai']], ['Australia', ['au', 'australian']], ['New Zealand', ['nz', 'new zealander', 'kiwi']],
  ['Brazil', ['br', 'brazilian']], ['Argentina', ['ar', 'argentine', 'argentinian']], ['Chile', ['cl', 'chilean']], ['Colombia', ['co', 'colombian']],
  ['Peru', ['pe', 'peruvian']], ['South Africa', ['za', 'south african']], ['Nigeria', ['ng', 'nigerian']], ['Kenya', ['ke', 'kenyan']], ['Egypt', ['eg', 'egyptian']],
  ['Ukraine', ['ua', 'ukrainian']], ['Estonia', ['ee', 'estonian']], ['Lithuania', ['lt', 'lithuanian']], ['Latvia', ['lv', 'latvian']], ['Serbia', ['rs', 'serbian']],
  ['Croatia', ['hr', 'croatian']], ['Hungary', ['hu', 'hungarian']], ['Luxembourg', ['lu']],
];

/** The country a name stands for ("USA", "American", "uk"), or '' when Wera does not know it. */
export function countryNamed(name: string): string {
  const n = norm(name);
  if (!n) return '';
  return COUNTRIES.find(([c, other]) => norm(c) === n || other.includes(n))?.[0] ?? '';
}

/** Normalized aliases for a country name ("United Kingdom" -> ["united kingdom", "uk", "great britain", ...]). */
export function countryAliases(name: string): string[] {
  const canonical = countryNamed(name);
  if (!canonical) return [];
  const entry = COUNTRIES.find(([c]) => c === canonical);
  if (!entry) return [norm(canonical)];
  return [norm(entry[0]), ...entry[1]];
}

/** Whether two names mean the same country ("US" and "United States of America"). */
export function sameCountry(a: string, b: string): boolean {
  const x = countryNamed(a) || norm(a);
  const y = countryNamed(b) || norm(b);
  return !!x && x === y;
}

/**
 * The one country a question names ("Are you currently located in the
 * US?", "Are you a Singapore citizen?"), or '' when it names none or
 * several. "us" counts only written as a name ("US", "U.S."), never the
 * word ("join us").
 */
export function countryIn(question: string): string {
  const found = countriesIn(question);
  return found.length === 1 ? found[0]! : '';
}

// Places whose names hold a country's or a people's that they are not in or not all of (#488).
const REGIONS: [RegExp, string][] = [
  [/ (?:new mexico|gulf of mexico|new england) /g, ''],
  [/ british columbia /g, 'Canada'],
  [/ northern ireland /g, 'United Kingdom'],
];
// US towns named after a country: "Peru, Indiana", "Mexico, MO".
const NAMESAKES = new RegExp(`\\b(?:Peru|Mexico|Poland|Norway|China|Denmark|Holland|Egypt),\\s*(?:${[...Object.keys(US_STATES), ...Object.values(US_STATES)].join('|')})\\b`, 'g');

/** Every country a question names. */
export function countriesIn(question: string): string[] {
  const found = new Set<string>();
  let text = ` ${norm(question.replace(NAMESAKES, ' '))} `;
  for (const [name, country] of REGIONS) {
    if (country && text.search(name) >= 0) found.add(country);
    text = text.replace(name, ' ');
  }
  for (const [c, other] of COUNTRIES) {
    for (const name of [norm(c), ...other]) {
      // Skip 2-letter ISO codes in prose ("in", "no", "at", "be", "it", "us", "my", "co", "or", etc.) except "uk".
      if ((name.length <= 2 && name !== 'uk') || name === 'u s') continue;
      if (text.includes(` ${name} `)) found.add(c);
    }
  }
  if (/\bU\.?S\.?A?\b(?!\w)/.test(question.replace(/\bus\b/g, ''))) found.add('United States');
  return [...found];
}

/**
 * The answer to "are you in / a citizen of <country>?": "yes" when it
 * names the user's country, "no" when another; '' when Wera can't tell.
 */
export function countryAnswer(question: string, mine: string): string {
  const asked = countryIn(question);
  if (!asked || !mine.trim()) return '';
  // Living in Canada does not say whether it is in British Columbia.
  const text = ` ${norm(question)} `;
  if (sameCountry(asked, mine) && REGIONS.some(([name, country]) => country === asked && text.search(name) >= 0)) return '';
  return sameCountry(asked, mine) ? 'yes' : 'no';
}

// Cities jobs are often posted in outside the US, by country: a posting's
// location is often the city alone ("Munich", "London").
const CITIES: [string, string[]][] = [
  ['United Kingdom', ['london', 'manchester', 'edinburgh', 'glasgow', 'bristol', 'cambridge uk', 'oxford uk', 'leeds', 'belfast', 'cardiff']],
  ['Germany', ['berlin', 'munich', 'munchen', 'muenchen', 'hamburg', 'frankfurt', 'cologne', 'koln', 'stuttgart', 'dusseldorf']],
  ['France', ['paris', 'lyon', 'marseille', 'toulouse']], ['Ireland', ['dublin', 'cork', 'galway']], ['Netherlands', ['amsterdam', 'rotterdam', 'utrecht', 'eindhoven', 'the hague']],
  ['Spain', ['madrid', 'barcelona', 'valencia', 'malaga']], ['Portugal', ['lisbon', 'lisboa', 'porto']], ['Italy', ['milan', 'milano', 'rome', 'roma', 'turin']],
  ['Switzerland', ['zurich', 'geneva', 'lausanne', 'basel']], ['Austria', ['vienna', 'wien']], ['Belgium', ['brussels']], ['Sweden', ['stockholm', 'gothenburg', 'malmo']],
  ['Denmark', ['copenhagen']], ['Norway', ['oslo']], ['Finland', ['helsinki']], ['Poland', ['warsaw', 'krakow', 'wroclaw', 'gdansk']], ['Czech Republic', ['prague', 'brno']],
  ['Romania', ['bucharest', 'cluj napoca']], ['Israel', ['tel aviv', 'jerusalem', 'haifa']], ['United Arab Emirates', ['dubai', 'abu dhabi']],
  ['India', ['bangalore', 'bengaluru', 'hyderabad', 'pune', 'mumbai', 'new delhi', 'delhi', 'gurgaon', 'gurugram', 'noida', 'chennai']],
  ['Canada', ['toronto', 'vancouver', 'montreal', 'ottawa', 'calgary', 'waterloo']], ['Mexico', ['mexico city', 'guadalajara', 'monterrey']],
  ['Brazil', ['sao paulo', 'rio de janeiro']], ['Argentina', ['buenos aires']], ['Colombia', ['bogota', 'medellin']], ['Chile', ['santiago']],
  ['Japan', ['tokyo', 'osaka']], ['South Korea', ['seoul']], ['China', ['shanghai', 'beijing', 'shenzhen']], ['Australia', ['sydney', 'melbourne', 'brisbane', 'perth']],
  ['New Zealand', ['auckland', 'wellington']], ['Philippines', ['manila']], ['Kenya', ['nairobi']], ['Nigeria', ['lagos']], ['South Africa', ['cape town', 'johannesburg']],
  ['Estonia', ['tallinn']], ['Lithuania', ['vilnius']], ['Ukraine', ['kyiv', 'kiev']], ['Hungary', ['budapest']], ['Greece', ['athens']], ['Turkey', ['istanbul']],
];

/**
 * The country a job's place names: a country ("London, UK"), else a city
 * Wera knows outside the US ("Munich"), unless a US state is named
 * ("Paris, TX"). '' when it can't tell (#404, #414).
 */
export function jobCountry(place: string): string {
  const named = countryIn(place);
  if (named) return named;
  const text = ` ${norm(place)} `;
  const found = new Set(CITIES.filter(([, cities]) => cities.some((c) => text.includes(` ${c} `))).map(([c]) => c));
  const city = found.size === 1 ? [...found][0]! : '';
  if (Object.values(US_STATES).some((name) => text.includes(` ${norm(name)} `))) return '';
  // A code after the city: its country's own ("Munich, DE", "Bogota, CO"), else a US state's ("Manchester, NH").
  const code = /[,\s]\s*([A-Z]{2})\b(?!.*[,\s][A-Z]{2}\b)/.exec(place)?.[1] ?? '';
  if (US_STATES[code]) return city && countryAliases(city).includes(code.toLowerCase()) ? city : '';
  // "London, Ontario" is in Canada.
  if (CA_PROVINCES[code] || Object.values(CA_PROVINCES).some((name) => text.includes(` ${norm(name)} `))) return 'Canada';
  return city;
}
