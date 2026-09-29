export type MatchMethod = 'learned_mapping' | 'exact_match' | 'exact_alias' | 'token_similarity' | 'semantic_match' | 'unmatched';

export interface FieldMatchResult {
  fieldId: string;
  fieldLabel: string;
  profileKey: string | null;
  confidence: number;
  matchMethod: MatchMethod;
  value: string | number | boolean | null;
}
