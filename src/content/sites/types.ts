import type { FieldPurpose } from '../../shared/types';
import type { Field } from '../fields';

export interface Step {
  name: string;
  index: number;
  total: number;
}

export interface Site {
  name: string;
  /** Built-in site name preserved when wrapped by a remote rule, so custom widget fillers stay active. */
  baseName?: string;
  /** This document is this site's application (or a step of it). */
  matches(doc: Document): boolean;
  /** What a field is for, from the site's own names; undefined leaves it to the general rules (null: not Wera's to fill). */
  purpose?(f: Field): FieldPurpose | null | undefined;
  /** A field nothing Wera knows answers, whatever its label says (the address of a past employer): the person's, and never the AI's. */
  leave?(f: Field): boolean;
  /** The button that moves the application on (never Submit), when the general search would miss it. */
  next?(doc: Document): HTMLElement | null;
  /** Where the user is in a multi-step application. */
  step?(doc: Document): Step | null;
  /** A page that wants an account first (sign in or create one): what the user should do. */
  gate?(doc: Document): string | null;
  /** The way on when pressing Apply asks how to go on: Wera fills the form itself. */
  applyChoice?(doc: Document): HTMLElement | null;
  /** Time between fields: some sites need it to keep up (ms). */
  pace?: number;
  /** Time a site takes to read an attached resume and fill the form from it (ms). */
  readsResume?: number;
  /** Its job and school blocks are not Wera's to open: each needs saving by hand, and opening several breaks the page. */
  noBlocks?: boolean;
  /** Its rules already tell a block's fields from the applicant's (Workday's ids): classify trusts them inside blocks. */
  blockAware?: boolean;
}
