import { ExtractedField } from '../../content/extractor/types';
import { FieldMatchResult } from '../types';
import { LLMProvider } from './types';
import { ALLOWED_PROFILE_KEYS, VALID_PROFILE_KEY_SET } from './profileKeyRegistry';
import { UNEXPECTED_MODIFIER_WORDS } from '../aliasMatcher';
import { tokenizeText } from '../normalize';

export class SemanticMatcher {
  private provider: LLMProvider;

  constructor(provider: LLMProvider) {
    this.provider = provider;
  }

  async match(
    field: ExtractedField,
    flattenedProfile: Record<string, string | number | boolean | null>
  ): Promise<FieldMatchResult> {
    const label = field.label;

    if (!label || !label.trim()) {
      return {
        fieldId: field.id,
        fieldLabel: label,
        profileKey: null,
        confidence: 0,
        matchMethod: 'unmatched',
        value: null,
      };
    }

    // Entity Safety Check: Hard reject any third-party relative/emergency contact labels
    const tokens = tokenizeText(label);
    const hasModifier = tokens.some((t) => UNEXPECTED_MODIFIER_WORDS.has(t));
    if (hasModifier) {
      return {
        fieldId: field.id,
        fieldLabel: label,
        profileKey: null,
        confidence: 0,
        matchMethod: 'unmatched',
        value: null,
      };
    }

    try {
      // Call LLM Provider passing ONLY label and key descriptors (NO profile values!)
      const response = await this.provider.matchFieldLabel(label, ALLOWED_PROFILE_KEYS);

      // Validate response structure
      if (!response || typeof response !== 'object') {
        return this.unmatchedResult(field);
      }

      const { profileKey, confidence } = response;

      // Validate confidence limits [0, 1] and threshold (>= 0.70)
      if (typeof confidence !== 'number' || isNaN(confidence) || confidence < 0.70 || confidence > 1.0) {
        return this.unmatchedResult(field);
      }

      // Validate profile key existence in schema
      if (!profileKey || !VALID_PROFILE_KEY_SET.has(profileKey)) {
        return this.unmatchedResult(field);
      }

      // Retrieve actual profile value safely from local profile store (NEVER from LLM!)
      const val = flattenedProfile[profileKey];

      return {
        fieldId: field.id,
        fieldLabel: label,
        profileKey,
        confidence,
        matchMethod: 'token_similarity', // or 'semantic_match'
        value: val !== undefined ? val : null,
      };
    } catch (err) {
      // Graceful fallback on LLM / network failure
      console.warn(`[SemanticMatcher] Provider error for label "${label}":`, err);
      return this.unmatchedResult(field);
    }
  }

  private unmatchedResult(field: ExtractedField): FieldMatchResult {
    return {
      fieldId: field.id,
      fieldLabel: field.label,
      profileKey: null,
      confidence: 0,
      matchMethod: 'unmatched',
      value: null,
    };
  }
}
