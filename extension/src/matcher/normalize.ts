/**
  * Normalizes string for matching:
  * - lowercase
  * - remove special punctuation except letters and digits
  * - normalize spaces
  */
export function normalizeText(text: string): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/[^\w\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Tokenizes text into unique non-empty words.
 */
export function tokenizeText(text: string): string[] {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  const stopWords = new Set(['a', 'an', 'the', 'of', 'in', 'for', 'on', 'at', 'to', 'your', 'please', 'enter', 'fill', 'provide']);
  return normalized
    .split(' ')
    .filter((word) => word.length > 0 && !stopWords.has(word));
}
