import { describe, expect, it } from 'vitest';
import { canonicalLinkedInUrl, readLinkedInJob } from './sites/linkedin';

describe('LinkedIn detail-pane extraction and URL canonicalization (#296)', () => {
  it('canonicalizes LinkedIn search and view URLs to /jobs/view/<id>', () => {
    expect(canonicalLinkedInUrl('https://www.linkedin.com/jobs/search/?currentJobId=4123456789&keywords=go'))
      .toBe('https://www.linkedin.com/jobs/view/4123456789');
    expect(canonicalLinkedInUrl('https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4123456789'))
      .toBe('https://www.linkedin.com/jobs/view/4123456789');
    expect(canonicalLinkedInUrl('https://www.linkedin.com/jobs/view/software-engineer-4123456789/?refId=abc'))
      .toBe('https://www.linkedin.com/jobs/view/4123456789');
  });

  it('extracts a clean JobDraft from the right-hand detail pane without left-pane noise', () => {
    Object.defineProperty(window, 'location', {
      value: new URL('https://www.linkedin.com/jobs/search/?currentJobId=4123456789&keywords=engineer'),
      writable: true,
      configurable: true,
    });
    document.body.innerHTML = `<main>
      <div class="scaffold-layout__list">
        <h1>25 results</h1>
        <div>Unrelated Role at FakeCorp $500k</div>
      </div>
      <div class="jobs-search__job-details--wrapper">
        <div class="job-details-jobs-unified-top-card__container--two-pane">
          <h1 class="job-details-jobs-unified-top-card__job-title">Backend Software Engineer</h1>
          <div class="job-details-jobs-unified-top-card__company-name">Acme Cloud</div>
          <div class="job-details-jobs-unified-top-card__primary-description-container">Dallas, TX · 2 days ago · 14 applicants</div>
          <span class="job-details-preferences-and-skills__pill">Remote</span>
          <span class="job-details-preferences-and-skills__pill">Full-time</span>
          <span class="job-details-preferences-and-skills__pill">$140,000/yr - $170,000/yr</span>
        </div>
        <div id="job-details">Build distributed Go services and PostgreSQL pipelines.</div>
      </div>
    </main>`;
    const draft = readLinkedInJob(document, location.href);
    expect(draft).not.toBeNull();
    expect(draft!.url).toBe('https://www.linkedin.com/jobs/view/4123456789');
    expect(draft!.title).toBe('Backend Software Engineer');
    expect(draft!.company).toBe('Acme Cloud');
    expect(draft!.location).toBe('Dallas, TX');
    expect(draft!.work_mode).toBe('remote');
    expect(draft!.employment_type).toBe('full-time');
    expect(draft!.salary).toContain('140K');
    expect(draft!.description).toContain('distributed Go services');
    expect(draft!.description).not.toContain('FakeCorp');
    expect(draft!.source).toBe('page-data');
  });
});
