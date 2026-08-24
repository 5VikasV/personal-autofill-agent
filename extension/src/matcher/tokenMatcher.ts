import { tokenizeText, normalizeText } from './normalize';
import { ALIAS_MAP, UNEXPECTED_MODIFIER_WORDS } from './aliasMatcher';

export function matchTokenSimilarity(label: string): { profileKey: string; confidence: number } | null {
  const normalized = normalizeText(label);
  if (!normalized) return null;

  // Ignore excessively long prose labels (> 150 characters) to prevent false token similarity matches
  if (normalized.length > 150) {
    return null;
  }

  const rawTokens = tokenizeText(label);
  const labelTokens = new Set(rawTokens);
  if (labelTokens.size === 0 || labelTokens.size > 12) return null;

  const hasModifier = rawTokens.some((t) => UNEXPECTED_MODIFIER_WORDS.has(t));

  let bestKey: string | null = null;
  let maxScore = 0;

  for (const [profileKey, aliases] of Object.entries(ALIAS_MAP)) {
    for (const alias of aliases) {
      const aliasTokensList = tokenizeText(alias);
      const aliasTokens = new Set(aliasTokensList);
      if (aliasTokens.size === 0) continue;

      const aliasHasModifier = aliasTokensList.some((t) => UNEXPECTED_MODIFIER_WORDS.has(t));
      if (hasModifier && !aliasHasModifier) {
        continue;
      }

      // Calculate Jaccard similarity between labelTokens and aliasTokens
      let intersectionCount = 0;
      labelTokens.forEach((token) => {
        if (aliasTokens.has(token)) {
          intersectionCount++;
        }
      });

      const unionSize = new Set([...labelTokens, ...aliasTokens]).size;
      const score = unionSize > 0 ? intersectionCount / unionSize : 0;

      if (score > maxScore) {
        maxScore = score;
        bestKey = profileKey;
      }
    }
  }

  // Threshold check: return match only if score >= 0.70 (Do NOT weaken confidence threshold!)
  if (bestKey && maxScore >= 0.70) {
    const confidence = Number((0.75 + (maxScore - 0.70) * (0.15 / 0.30)).toFixed(2));
    return { profileKey: bestKey, confidence };
  }

  return null;
}
