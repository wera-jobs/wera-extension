// Values that stand for a file rather than text: the panel proposes them
// and the page script attaches the file when it fills.

/** Attach the resume (a file input). */
export const RESUME = '__resume__';
/** Insert the cover letter (a text box), or attach it as a PDF (a file input). */
export const LETTER = '__letter__';

/**
 * Values to try in turn, best first: "Dallas, TX || Texas || United
 * States" fits a city box, a list of states or a list of countries.
 * A text box takes the first.
 */
export const OR = ' || ';
export const alternatives = (value: string) => value.split(OR).map((v) => v.trim()).filter(Boolean);
export const firstChoice = (value: string) => alternatives(value)[0] ?? '';
