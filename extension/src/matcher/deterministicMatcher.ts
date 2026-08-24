import { PersonalProfile } from '../../../shared/schemas/profile';
import { flattenProfile } from '../profile/defaultProfile';
import { ExtractedField } from '../content/extractor/types';
import { FieldMatchResult } from './types';
import { matchAlias } from './aliasMatcher';
import { matchTokenSimilarity } from './tokenMatcher';

export function matchField(
  field: ExtractedField,
  profile: PersonalProfile
): FieldMatchResult {
  const flattened = flattenProfile(profile);
  const label = field.label;

  // 1. Direct key match (e.g., if label is "contact.email" or "email")
  const normalizedLabel = label.toLowerCase().trim();
  if (normalizedLabel in flattened) {
    const val = flattened[normalizedLabel];
    return {
      fieldId: field.id,
      fieldLabel: label,
      profileKey: normalizedLabel,
      confidence: 1.0,
      matchMethod: 'exact_match',
      value: val !== undefined ? val : null,
    };
  }

  // 2. Alias match
  const aliasResult = matchAlias(label);
  if (aliasResult) {
    const val = flattened[aliasResult.profileKey];
    return {
      fieldId: field.id,
      fieldLabel: label,
      profileKey: aliasResult.profileKey,
      confidence: aliasResult.confidence,
      matchMethod: 'exact_alias',
      value: val !== undefined ? val : null,
    };
  }

  // 3. Token similarity match
  const tokenResult = matchTokenSimilarity(label);
  if (tokenResult) {
    const val = flattened[tokenResult.profileKey];
    return {
      fieldId: field.id,
      fieldLabel: label,
      profileKey: tokenResult.profileKey,
      confidence: tokenResult.confidence,
      matchMethod: 'token_similarity',
      value: val !== undefined ? val : null,
    };
  }

  // 4. No match found
  return {
    fieldId: field.id,
    fieldLabel: label,
    profileKey: null,
    confidence: 0,
    matchMethod: 'unmatched',
    value: null,
  };
}

export function matchFields(
  fields: ExtractedField[],
  profile: PersonalProfile
): FieldMatchResult[] {
  return fields.map((field) => matchField(field, profile));
}
