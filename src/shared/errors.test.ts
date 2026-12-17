import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { describeError, isSignedOut } from './errors';

describe('describeError', () => {
  it('says what to do, never a bare status', () => {
    expect(describeError(new ApiError(401, 'unauthorized'))).toBe('Your Wera sign-in has ended. Sign in again from the Wera panel.');
    expect(describeError(new ApiError(502, '502 Bad Gateway'))).toMatch(/isn't answering \(error 502\).*tunnel/);
    expect(describeError(new ApiError(530, '530 '))).toMatch(/isn't answering \(error 530\)/);
    expect(describeError(new ApiError(500, '500 Internal Server Error'))).toMatch(/hit a problem \(error 500\)/);
    expect(describeError(new ApiError(429, 'slow down'))).toMatch(/Wait a minute/);
  });

  it('says a 503 is the server unable to do it now, not unreachable (#305)', () => {
    expect(describeError(new ApiError(503, '503 Service Unavailable'))).toMatch(/can't do this right now \(error 503\)/);
    expect(describeError(new ApiError(503, 'cover letters are not configured on this server'), "Couldn't make the cover letter PDF"))
      .toBe("Couldn't make the cover letter PDF. Cover letters are not configured on this server.");
    expect(describeError(new ApiError(504, '504 Gateway Timeout'))).toMatch(/isn't answering/);
  });

  it('keeps the server\'s own words, as a sentence', () => {
    expect(describeError(new ApiError(400, 'finish your profile first'))).toBe('Finish your profile first.');
    expect(describeError(new ApiError(502, 'the AI service did not answer; try again'))).toBe('The AI service did not answer; try again.');
  });

  it('puts the cause after what failed', () => {
    expect(describeError(new ApiError(0, "Can't reach your Wera server at https://w.example."), "Couldn't load your resume"))
      .toBe("Couldn't load your resume. Can't reach your Wera server at https://w.example.");
  });

  it('turns Chrome\'s messages for a cut-off page into what to do', () => {
    expect(describeError(new Error('Extension context invalidated.'))).toBe('Wera was updated: reload this page to keep using it.');
    expect(describeError(new Error('Could not establish connection. Receiving end does not exist.'))).toMatch(/Reload it/);
    expect(describeError(undefined)).toBe('Something went wrong.');
  });
});

describe('a wrong password (#397)', () => {
  it("says so, rather than that the sign-in ended", () => {
    const wrong = new ApiError(401, 'wrong email or password');
    expect(describeError(wrong, "Couldn't connect to Wera")).toBe("Couldn't connect to Wera. Wrong email or password.");
    expect(isSignedOut(wrong)).toBe(false);
    expect(describeError(new ApiError(401, 'not signed in'))).toMatch(/sign-in has ended/);
    expect(isSignedOut(new ApiError(401, 'not signed in'))).toBe(true);
  });
});
