import { describe, expect, it } from 'vitest';
import { applyLink } from './listen';

const button = (html: string) => {
  document.body.innerHTML = html;
  return document.querySelector<HTMLElement>('[data-t]');
};

describe('applyLink', () => {
  it("gives where a link-shaped Apply button leads", () => {
    expect(applyLink(button('<a href="https://job-boards.greenhouse.io/acme/jobs/1"><span data-t>Apply</span></a>'))).toBe('https://job-boards.greenhouse.io/acme/jobs/1');
  });

  it('gives nothing for a button, a script link, or this same page', () => {
    expect(applyLink(button('<button data-t>Apply</button>'))).toBeUndefined();
    expect(applyLink(button('<a data-t href="javascript:void(0)">Apply</a>'))).toBeUndefined();
    expect(applyLink(button(`<a data-t href="${location.href}">Apply</a>`))).toBeUndefined();
    expect(applyLink(null)).toBeUndefined();
  });
});
