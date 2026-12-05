// The night's score per system from the postings' runs: the share of
// required fields filled. Shared by the live test and the rescore script.

/** Whether a saved field is react-select's required shim, read as a field before #308: unlabelled text. */
export const isShim = (f) => f.kind === 'text' && !f.label;

export function summarize(runs, systems, ranOn) {
  return {
    ran_on: ranOn,
    systems: systems.map((system) => {
      const mine = runs.filter((r) => r.system === system);
      const fields = mine.flatMap((r) => r.fields ?? []).filter((f) => !isShim(f));
      const required = fields.filter((f) => f.required);
      return {
        system, postings: mine.length, failed: mine.filter((r) => !r.ok).length,
        fields: fields.length, filled: fields.filter((f) => f.filled).length,
        // A posting that failed to fill counts as none of its required fields filled: at least one.
        required: required.length + mine.filter((r) => !r.ok).length,
        required_filled: required.filter((f) => f.filled).length,
      };
    }).filter((s) => s.postings > 0),
  };
}
