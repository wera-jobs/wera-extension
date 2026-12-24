// Greenhouse: job boards (job-boards.greenhouse.io), the older boards, and
// the form embedded in careers pages. Fields are named for what they hold
// ("first_name", "school--0", "question_8692471006" for the employer's own).
import type { FieldPurpose } from '../../shared/types';
import type { Field } from '../fields';
import type { Site } from './types';

const NAMES: [RegExp, FieldPurpose | null][] = [
  [/^(job_application\[)?first_name\]?$/, 'first_name'],
  [/^(job_application\[)?last_name\]?$/, 'last_name'],
  [/^preferred_name$/, 'preferred_name'],
  [/^(job_application\[)?email\]?$/, 'email'],
  [/^(job_application\[)?phone\]?$/, 'phone'],
  [/^country$/, 'country'],
  [/^candidate-location$|^job_application\[location\]$/, 'location'],
  [/^(job_application\[)?resume\]?$/, 'resume'],
  [/^(job_application\[)?cover_letter\]?$/, 'cover_letter'],
  [/^school--\d+$|^educations\[\d+\]\.school_name_id$/, 'edu_school'],
  [/^degree--\d+$|^educations\[\d+\]\.degree_id$/, 'edu_degree'],
  [/^discipline--\d+$|^educations\[\d+\]\.discipline_id$/, 'edu_major'],
  [/^start-(month|year)--\d+$|^educations\[\d+\]\.start_date\.(month|year)$/, 'edu_start'],
  [/^end-(month|year)--\d+$|^educations\[\d+\]\.end_date\.(month|year)$/, 'edu_end'],
  // The employment block ("company-name-0", "start-date-year-0"): its start is a job's, not when the person can start.
  [/^company-name-\d+$/, 'exp_company'],
  [/^title-\d+$/, 'exp_title'],
  [/^start-date-(month|year)-\d+$/, 'exp_start'],
  [/^end-date-(month|year)-\d+$/, 'exp_end'],
  [/^current-role-\d+(_\d+)?$/, 'exp_current'],
  [/^gender$/, 'gender'],
  [/^hispanic_ethnicity$/, 'hispanic'],
  [/^race$/, 'race'],
  [/^veteran_status$/, 'veteran'],
  [/^disability_status$/, 'disability'],
  // The phone box's country picker: part of the phone, not a question.
  [/^iti-\d+__search-input$/, null],
];

function purpose(f: Field): FieldPurpose | null | undefined {
  const keys = [f.el.id, f.el.getAttribute('name') ?? '', ...f.hints.split(/\s+/)].filter(Boolean);
  for (const key of keys) {
    if (/^country$/.test(key)) {
      // Greenhouse's phone country-code combobox uses id="country" next to #phone and lists "United States +1".
      const hasPlus = f.options.some((o) => /\+\d{1,4}\b/.test(o.label));
      const nearPhone = !!f.el.closest('fieldset, .field, .phone-input, [class*="phone" i]')?.querySelector('#phone, input[name*="phone" i], input[type="tel"]')
        || !!f.el.parentElement?.parentElement?.querySelector('#phone, input[type="tel"]');
      if (hasPlus || nearPhone) return 'phone_code';
      return 'country';
    }
    for (const [re, p] of NAMES) if (re.test(key)) return p;
  }
  return undefined;
}

// Teamtailor's application is a <turbo-frame id="application_form">: not Greenhouse's (#421).
export const greenhouse: Site = {
  name: 'Greenhouse',
  matches: (doc) => /^(job-)?boards(\.eu)?\.greenhouse\.io$/i.test(doc.location?.hostname ?? '') || !!doc.querySelector('#application_form:not(turbo-frame), #grnhse_app form'),
  purpose,
};
