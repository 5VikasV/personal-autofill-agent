import { describe, it, expect } from 'vitest';
import { matchField } from '../src/matcher/deterministicMatcher';
import { DEFAULT_PROFILE } from '../src/profile/defaultProfile';
import { ExtractedField } from '../src/content/extractor/types';
import { PersonalProfile } from '../../shared/schemas/profile';

describe('Adversarial & Entity-Confusion Field Matcher Test Suite', () => {
  describe('Valid Semantic Variations', () => {
    const validVariations = [
      { label: "What's your name?", expectedKey: 'personal.full_name' },
      { label: 'Name of applicant', expectedKey: 'personal.full_name' },
      { label: 'How should we address you?', expectedKey: 'personal.full_name' },
      { label: 'Official name', expectedKey: 'personal.full_name' },
      { label: 'Best email to reach you', expectedKey: 'contact.email' },
      { label: 'Current residential location', expectedKey: 'address.full' },
      { label: 'Where do you currently live?', expectedKey: 'address.full' },
      { label: "Name of institution you're studying at", expectedKey: 'education.college' },
    ];

    validVariations.forEach(({ label, expectedKey }) => {
      it(`correctly maps "${label}" to ${expectedKey}`, () => {
        const field: ExtractedField = {
          id: label,
          label,
          type: 'text',
          required: false,
          element: {} as HTMLElement,
        };
        const result = matchField(field, DEFAULT_PROFILE);
        expect(result.profileKey).toBe(expectedKey);
        expect(result.confidence).toBeGreaterThanOrEqual(0.70);
      });
    });
  });

  describe('Entity-Confusion Cases (Must NOT Match Any User Profile Key)', () => {
    const entityConfusionLabels = [
      "Father's Name",
      "Mother's Name",
      "Guardian Name",
      "Emergency Contact Name",
      "Spouse Name",
      "Father's Designation",
      "Mother's Occupation",
      "Emergency Contact Number",
    ];

    entityConfusionLabels.forEach((label) => {
      it(`strictly rejects entity-confusion label "${label}"`, () => {
        const field: ExtractedField = {
          id: label,
          label,
          type: 'text',
          required: false,
          element: {} as HTMLElement,
        };
        const result = matchField(field, DEFAULT_PROFILE);

        // Verify NO profile key is selected when field refers to another person/entity
        expect(result.profileKey).toBeNull();
        expect(result.matchMethod).toBe('unmatched');
        expect(result.confidence).toBe(0);
        expect(result.value).toBeNull();
      });
    });
  });

  describe('Edge & Boundary Cases', () => {
    it('handles empty and whitespace-only labels cleanly', () => {
      const emptyLabels = ['', '   ', '\t\n  '];
      emptyLabels.forEach((label) => {
        const field: ExtractedField = {
          id: 'f_empty',
          label,
          type: 'text',
          required: false,
          element: {} as HTMLElement,
        };
        const result = matchField(field, DEFAULT_PROFILE);
        expect(result.profileKey).toBeNull();
        expect(result.matchMethod).toBe('unmatched');
      });
    });

    it('rejects matches for very long instruction/prose text', () => {
      const longLabel =
        'Please read all terms carefully before filling out this section. Make sure your answers are truthful and accurate according to official government documentation. Any discrepancy may result in rejection of this application.';
      const field: ExtractedField = {
        id: 'f_long',
        label: longLabel,
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };
      const result = matchField(field, DEFAULT_PROFILE);
      expect(result.profileKey).toBeNull();
      expect(result.matchMethod).toBe('unmatched');
    });

    it('handles punctuation-heavy labels correctly', () => {
      const fieldPunct: ExtractedField = {
        id: 'f_punct',
        label: '???!!!----***',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };
      const resultPunct = matchField(fieldPunct, DEFAULT_PROFILE);
      expect(resultPunct.profileKey).toBeNull();

      const fieldEmailWithPunct: ExtractedField = {
        id: 'f_email_punct',
        label: '...Email...Address???',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };
      const resultEmail = matchField(fieldEmailWithPunct, DEFAULT_PROFILE);
      expect(resultEmail.profileKey).toBe('contact.email');
    });

    it('handles fields matched to keys with no profile value (null value in profile)', () => {
      const profileWithoutLinkedin: PersonalProfile = {
        ...DEFAULT_PROFILE,
        social: {
          ...DEFAULT_PROFILE.social,
          linkedin: null,
        },
      };

      const field: ExtractedField = {
        id: 'f_no_val',
        label: 'LinkedIn Profile URL',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = matchField(field, profileWithoutLinkedin);
      expect(result.profileKey).toBe('social.linkedin');
      expect(result.confidence).toBeGreaterThanOrEqual(0.70);
      expect(result.value).toBeNull();
    });

    it('does not weaken confidence threshold below 0.70 for ambiguous queries', () => {
      const ambiguousField: ExtractedField = {
        id: 'f_ambiguous',
        label: 'Random Unrelated Specific Question',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = matchField(ambiguousField, DEFAULT_PROFILE);
      expect(result.confidence).toBe(0);
      expect(result.profileKey).toBeNull();
    });
  });
});
