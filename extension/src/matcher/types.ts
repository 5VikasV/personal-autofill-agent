export type MatchMethod = 'exact_match' | 'exact_alias' | 'token_similarity' | 'unmatched';

export interface FieldMatchResult {
  fieldId: string;
  fieldLabel: string;
  profileKey: string | null;
  confidence: number;
  matchMethod: MatchMethod;
  value: string | number | boolean | null;
}
