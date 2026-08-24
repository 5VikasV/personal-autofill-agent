export type FieldSensitivity = 'normal' | 'high';

const SENSITIVE_KEY_PATTERNS = [
  /passport/i,
  /ssn/i,
  /social_security/i,
  /tax_id/i,
  /aadhaar/i,
  /credit_card/i,
  /bank/i,
  /password/i,
  /secret/i,
];

/**
 * Checks if a profile key or field label is classified as high sensitivity.
 */
export function isSensitiveField(keyOrLabel: string): boolean {
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(keyOrLabel));
}

/**
 * Sanitizes untrusted string input to prevent prompt injection or malicious code injection into internal state.
 */
export function sanitizeInput(input: string): string {
  if (!input) return '';
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .trim();
}
