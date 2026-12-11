/**
 * Helpers for text fields that are written as bullet points, one per line
 * (e.g. the "performance standard" of a KPI). The text is stored as plain
 * text with a "• " at the start of each line, so it reads as bullets
 * everywhere it is shown, not only in the editor.
 */

export const BULLET = "• ";

const LEADING_MARKER = /^\s*(?:[•●▪◦·*-]\s+|[•●▪◦·*-]$)?/;

/** Put exactly one "• " at the start of every line (existing markers are unified). */
export function toBulletLines(text: string): string {
  if (!text) return "";
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => {
      const stripped = line.replace(LEADING_MARKER, "");
      // a line the user is still typing ("•" or "• ") stays as an empty bullet
      return BULLET + stripped;
    })
    .join("\n");
}

/** Normalise what is stored so the editor always shows bullets (old plain-text values included). */
export function bulletsForEditing(stored: string | undefined | null): string {
  const text = (stored ?? "").trim();
  return text ? toBulletLines(text) : "";
}

/** Drop empty bullet lines and surrounding whitespace before saving. */
export function cleanBullets(text: string): string {
  return (text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trimEnd())
    .filter((l) => l.replace(LEADING_MARKER, "").trim() !== "")
    .join("\n")
    .trim();
}
