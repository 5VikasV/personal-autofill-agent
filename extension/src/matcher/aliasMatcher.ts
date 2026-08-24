import { normalizeText, tokenizeText } from './normalize';

export const ALIAS_MAP: Record<string, string[]> = {
  'personal.full_name': [
    'full name',
    'name',
    'your name',
    'name of applicant',
    'candidate name',
    'applicant name',
    'student name',
    'name as per official documents',
    'legal name',
    'name as per certificate',
    'what is your name',
    'whats your name',
    'what s your name',
    'how should we address you',
    'official name',
  ],
  'personal.first_name': ['first name', 'given name', 'forename'],
  'personal.last_name': ['last name', 'surname', 'family name'],
  'personal.date_of_birth': ['date of birth', 'dob', 'birth date', 'birthday', 'date of birth dd mm yyyy'],
  'personal.age': ['age', 'your age', 'age in years'],
  'contact.email': [
    'email',
    'email address',
    'e mail',
    'e mail address',
    'contact email',
    'email id',
    'official email',
    'personal email',
    'best email to reach you',
    'best email',
  ],
  'contact.phone': [
    'phone',
    'phone number',
    'mobile',
    'mobile number',
    'contact number',
    'telephone',
    'phone no',
    'whatsapp number',
    'cell phone',
    'contact phone',
  ],
  'address.street': ['street', 'street address', 'address line 1', 'address line 2'],
  'address.city': ['city', 'town'],
  'address.state': ['state', 'province', 'region'],
  'address.country': ['country', 'nation'],
  'address.postal_code': ['postal code', 'zip code', 'zip', 'pincode', 'pin code'],
  'address.full': [
    'full address',
    'complete address',
    'contact address',
    'residential address',
    'home address',
    'mailing address',
    'current residential location',
    'residential location',
    'where do you currently live',
  ],
  'education.college': [
    'college',
    'college name',
    'university',
    'institution',
    'school',
    'name of college',
    'institute name',
    'educational institution',
    'college university name',
    'name of institution',
    'name of institution you re studying at',
    'name of institution you are studying at',
    'institution you re studying at',
    'institution you are studying at',
  ],
  'education.degree': ['degree', 'qualification', 'course', 'education level', 'program', 'degree program'],
  'education.branch': ['branch', 'department', 'stream', 'specialization', 'major', 'field of study'],
  'education.graduation_year': ['graduation year', 'year of passing', 'pass out year', 'passing year', 'batch'],
  'social.linkedin': ['linkedin', 'linkedin url', 'linkedin profile', 'linkedin link'],
  'social.github': ['github', 'github url', 'github profile', 'github link'],
  'social.portfolio': ['portfolio', 'portfolio url', 'website', 'personal website', 'portfolio link'],
  'work.company': ['company', 'current company', 'organization', 'employer', 'company name'],
  'work.job_title': ['job title', 'role', 'designation', 'position', 'current role'],
  'work.experience_years': ['years of experience', 'experience', 'total experience', 'work experience', 'years of work experience'],
};

// Modifier words that alter entity target (e.g., father's name vs user's name)
export const UNEXPECTED_MODIFIER_WORDS = new Set([
  'father',
  'fathers',
  'mother',
  'mothers',
  'parent',
  'parents',
  'guardian',
  'guardians',
  'spouse',
  'spouses',
  'emergency',
  'relative',
  'relatives',
  'friend',
  'friends',
]);

/**
 * Maps normalized input label against alias map.
 */
export function matchAlias(label: string): { profileKey: string; confidence: number } | null {
  const normalized = normalizeText(label);
  if (!normalized) return null;

  // Ignore excessively long prose labels (> 150 characters) to avoid accidental phrase matches in instructions
  if (normalized.length > 150) {
    return null;
  }

  const labelTokens = tokenizeText(label);

  // Check if label contains modifying prefix (e.g. "father", "emergency")
  const hasModifier = labelTokens.some((token) => UNEXPECTED_MODIFIER_WORDS.has(token));

  // 1. Exact alias match
  for (const [profileKey, aliases] of Object.entries(ALIAS_MAP)) {
    for (const alias of aliases) {
      const normalizedAlias = normalizeText(alias);
      if (normalized === normalizedAlias) {
        // If label has modifier like "father's name", exact match "name" should not trigger unless alias has modifier
        const aliasHasModifier = tokenizeText(alias).some((t) => UNEXPECTED_MODIFIER_WORDS.has(t));
        if (hasModifier && !aliasHasModifier) {
          continue;
        }
        return { profileKey, confidence: 1.0 };
      }
    }
  }

  // 2. Phrase containment match (only for multi-word aliases to avoid single-word false positives)
  let bestMatch: { profileKey: string; confidence: number; aliasLength: number } | null = null;

  for (const [profileKey, aliases] of Object.entries(ALIAS_MAP)) {
    for (const alias of aliases) {
      const normalizedAlias = normalizeText(alias);
      const aliasWordCount = normalizedAlias.split(' ').length;

      // Only allow phrase containment for multi-word aliases (e.g. "full name", "college name", "date of birth")
      if (aliasWordCount >= 2 && normalized.includes(normalizedAlias)) {
        const aliasHasModifier = tokenizeText(alias).some((t) => UNEXPECTED_MODIFIER_WORDS.has(t));
        if (hasModifier && !aliasHasModifier) {
          continue;
        }

        if (!bestMatch || normalizedAlias.length > bestMatch.aliasLength) {
          bestMatch = { profileKey, confidence: 0.95, aliasLength: normalizedAlias.length };
        }
      }
    }
  }

  if (bestMatch) {
    return { profileKey: bestMatch.profileKey, confidence: bestMatch.confidence };
  }

  return null;
}
