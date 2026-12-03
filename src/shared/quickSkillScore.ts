/** Fast local keyword match against a card's title/snippet when Wera has no scored copy yet. */
export function quickSkillScore(text: string, skills: string[]): number | null {
  if (!skills.length) return null;
  const hay = ` ${text.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ')} `;
  let matched = 0;
  const uniq = [...new Set(skills.map((s) => s.trim().toLowerCase()).filter((s) => s.length >= 2))].slice(0, 40);
  for (const s of uniq) {
    if (hay.includes(` ${s} `)) matched++;
  }
  if (!matched) return null;
  // Scale 1..6 matched skills in a short card snippet into a 55..92 quick match estimate.
  return Math.min(92, 48 + matched * 9);
}
