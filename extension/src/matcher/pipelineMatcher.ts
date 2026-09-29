import { PersonalProfile } from '../../../shared/schemas/profile';
import { ExtractedField } from '../content/extractor/types';
import { FieldMatchResult } from './types';
import { matchField } from './deterministicMatcher';
import { SemanticMatcher } from './semantic/semanticMatcher';
import { LLMProvider } from './semantic/types';
import { MockLLMProvider } from './semantic/mockLLMProvider';
import { flattenProfile } from '../profile/defaultProfile';
import { UNEXPECTED_MODIFIER_WORDS } from './aliasMatcher';
import { tokenizeText } from './normalize';
import { VALID_PROFILE_KEY_SET } from './semantic/profileKeyRegistry';
import { isSensitiveField } from '../security/sensitive';

export class PipelineMatcher {
  private semanticMatcher: SemanticMatcher | null;

  constructor(provider: LLMProvider | null = new MockLLMProvider()) {
    this.semanticMatcher = provider ? new SemanticMatcher(provider) : null;
  }

  /**
   * Evaluates a form field through the 5-stage privacy & security pipeline:
   * 1. Entity Safety Precheck
   * 2. Deterministic Matcher
   * 3. Semantic Matcher (Fallback)
   * 4. Entity Safety Postcheck
   * 5. ProfileStore Value Resolution
   */
  async matchFieldInPipeline(
    field: ExtractedField,
    profile: PersonalProfile
  ): Promise<FieldMatchResult> {
    const label = field.label;
    const flattened = flattenProfile(profile);

    // Stage 1: Entity Safety Precheck
    if (this.isThirdPartyEntity(label) || isSensitiveField(label)) {
      return this.unmatchedResult(field);
    }

    // Stage 2: Deterministic Matcher
    const detResult = matchField(field, profile);
    if (detResult.profileKey && detResult.confidence >= 0.90) {
      // Stage 4 & 5 for deterministic result
      return this.resolveProfileValue(field, detResult.profileKey, detResult.confidence, detResult.matchMethod, flattened);
    }

    // Stage 3: Semantic Matcher (Fallback)
    if (!this.semanticMatcher) return this.unmatchedResult(field);
    const semResult = await this.semanticMatcher.match(field, flattened);

    // Stage 4: Entity Safety Postcheck & Schema Validation
    const candidateKey = semResult.profileKey || detResult.profileKey;
    const candidateConfidence = semResult.profileKey ? semResult.confidence : detResult.confidence;
    const candidateMethod = semResult.profileKey ? 'token_similarity' : detResult.matchMethod;

    if (!candidateKey || candidateConfidence < 0.70 || !VALID_PROFILE_KEY_SET.has(candidateKey) || this.isThirdPartyEntity(label) || isSensitiveField(candidateKey)) {
      return this.unmatchedResult(field);
    }

    // Stage 5: ProfileStore Value Resolution
    return this.resolveProfileValue(field, candidateKey, candidateConfidence, candidateMethod, flattened);
  }

  async matchFieldsInPipeline(
    fields: ExtractedField[],
    profile: PersonalProfile
  ): Promise<FieldMatchResult[]> {
    return Promise.all(fields.map((f) => this.matchFieldInPipeline(f, profile)));
  }

  private isThirdPartyEntity(label: string): boolean {
    if (!label) return false;
    const tokens = tokenizeText(label);
    return tokens.some((token) => UNEXPECTED_MODIFIER_WORDS.has(token));
  }

  private resolveProfileValue(
    field: ExtractedField,
    profileKey: string,
    confidence: number,
    matchMethod: FieldMatchResult['matchMethod'],
    flattenedProfile: Record<string, string | number | boolean | null>
  ): FieldMatchResult {
    // Value comes ONLY from ProfileStore (flattenedProfile), NEVER from LLM!
    const value = flattenedProfile[profileKey];
    return {
      fieldId: field.id,
      fieldLabel: field.label,
      profileKey,
      confidence,
      matchMethod,
      value: value !== undefined ? value : null,
    };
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
