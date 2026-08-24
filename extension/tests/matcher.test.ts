import { describe, it, expect } from 'vitest';
import { matchField, matchFields } from '../src/matcher/deterministicMatcher';
import { DEFAULT_PROFILE } from '../src/profile/defaultProfile';
import { ExtractedField } from '../src/content/extractor/types';
import { PersonalProfile } from '../../shared/schemas/profile';

describe('Deterministic Matcher', () => {
  it('matches exact profile keys', () => {
    const field: ExtractedField = {
      id: 'f1',
      label: 'contact.email',
      type: 'text',
      required: true,
      element: {} as HTMLElement,
    };
    const result = matchField(field, DEFAULT_PROFILE);
    expect(result.profileKey).toBe('contact.email');
    expect(result.confidence).toBe(1.0);
    expect(result.matchMethod).toBe('exact_match');
    expect(result.value).toBe('vikas@example.com');
  });

  it('matches exact alias variations', () => {
    const testCases = [
      { label: 'Full Name', expectedKey: 'personal.full_name', expectedVal: 'Vikas V' },
      { label: 'Mobile Number', expectedKey: 'contact.phone', expectedVal: '+919876543210' },
      { label: 'College Name', expectedKey: 'education.college', expectedVal: 'New Horizon College of Engineering' },
      { label: 'Date of Birth', expectedKey: 'personal.date_of_birth', expectedVal: '2004-05-15' },
      { label: 'Zip Code', expectedKey: 'address.postal_code', expectedVal: '560103' },
    ];

    testCases.forEach(({ label, expectedKey, expectedVal }) => {
      const field: ExtractedField = {
        id: label,
        label,
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };
      const result = matchField(field, DEFAULT_PROFILE);
      expect(result.profileKey).toBe(expectedKey);
      expect(result.matchMethod).toBe('exact_alias');
      expect(result.value).toBe(expectedVal);
    });
  });

  it('handles casing, punctuation, and extra whitespace', () => {
    const field: ExtractedField = {
      id: 'f_punct',
      label: '  E-MAIL  ADDRESS? * ',
      type: 'text',
      required: true,
      element: {} as HTMLElement,
    };
    const result = matchField(field, DEFAULT_PROFILE);
    expect(result.profileKey).toBe('contact.email');
    expect(result.value).toBe('vikas@example.com');
  });

  it('returns unmatched for unknown labels', () => {
    const field: ExtractedField = {
      id: 'f_unknown',
      label: "Father's Favorite Color",
      type: 'text',
      required: false,
      element: {} as HTMLElement,
    };
    const result = matchField(field, DEFAULT_PROFILE);
    expect(result.profileKey).toBeNull();
    expect(result.confidence).toBe(0);
    expect(result.matchMethod).toBe('unmatched');
    expect(result.value).toBeNull();
  });

  it('returns match with null value if profile value is missing', () => {
    const profileWithEmptyGithub: PersonalProfile = {
      ...DEFAULT_PROFILE,
      social: {
        ...DEFAULT_PROFILE.social,
        github: null,
      },
    };

    const field: ExtractedField = {
      id: 'f_github',
      label: 'GitHub URL',
      type: 'text',
      required: false,
      element: {} as HTMLElement,
    };

    const result = matchField(field, profileWithEmptyGithub);
    expect(result.profileKey).toBe('social.github');
    expect(result.value).toBeNull();
  });

  it('matches multiple fields in bulk', () => {
    const fields: ExtractedField[] = [
      { id: '1', label: 'Email', type: 'text', required: true, element: {} as HTMLElement },
      { id: '2', label: 'Age', type: 'number', required: false, element: {} as HTMLElement },
      { id: '3', label: 'Random Label XYZ', type: 'text', required: false, element: {} as HTMLElement },
    ];

    const results = matchFields(fields, DEFAULT_PROFILE);
    expect(results).toHaveLength(3);
    expect(results[0].profileKey).toBe('contact.email');
    expect(results[1].profileKey).toBe('personal.age');
    expect(results[2].profileKey).toBeNull();
  });
});
