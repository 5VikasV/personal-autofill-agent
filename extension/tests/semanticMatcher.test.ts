import { describe, it, expect, beforeEach } from 'vitest';
import { SemanticMatcher } from '../src/matcher/semantic/semanticMatcher';
import { MockLLMProvider } from '../src/matcher/semantic/mockLLMProvider';
import { PipelineMatcher } from '../src/matcher/pipelineMatcher';
import { DEFAULT_PROFILE, flattenProfile } from '../src/profile/defaultProfile';
import { ExtractedField } from '../src/content/extractor/types';

describe('Semantic Matcher Layer & Pipeline Tests', () => {
  let mockProvider: MockLLMProvider;
  let semanticMatcher: SemanticMatcher;
  let pipelineMatcher: PipelineMatcher;
  const flattened = flattenProfile(DEFAULT_PROFILE);

  beforeEach(() => {
    mockProvider = new MockLLMProvider();
    semanticMatcher = new SemanticMatcher(mockProvider);
    pipelineMatcher = new PipelineMatcher(mockProvider);
  });

  describe('Valid Semantic Mappings', () => {
    it('maps natural language email question via semantic layer', async () => {
      const field: ExtractedField = {
        id: 'f_sem_email',
        label: 'What email address should we use to contact you?',
        type: 'text',
        required: true,
        element: {} as HTMLElement,
      };

      const result = await semanticMatcher.match(field, flattened);
      expect(result.profileKey).toBe('contact.email');
      expect(result.confidence).toBeGreaterThanOrEqual(0.70);
      expect(result.value).toBe('vikas@example.com');
    });

    it('maps natural language phone question via pipeline', async () => {
      const field: ExtractedField = {
        id: 'f_sem_phone',
        label: 'How can we reach you by phone?',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await pipelineMatcher.matchFieldInPipeline(field, DEFAULT_PROFILE);
      expect(result.profileKey).toBe('contact.phone');
      expect(result.value).toBe('+919876543210');
    });
  });

  describe('Entity Confusion & Third-Party Protections', () => {
    it('strictly rejects emergency contact phone number in semantic layer', async () => {
      const field: ExtractedField = {
        id: 'f_emergency_phone',
        label: "Emergency contact's phone number",
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await semanticMatcher.match(field, flattened);
      expect(result.profileKey).toBeNull();
      expect(result.matchMethod).toBe('unmatched');
      expect(result.value).toBeNull();
    });

    it('strictly rejects father designation in pipeline matcher', async () => {
      const field: ExtractedField = {
        id: 'f_father_desig',
        label: "Father's Designation",
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await pipelineMatcher.matchFieldInPipeline(field, DEFAULT_PROFILE);
      expect(result.profileKey).toBeNull();
      expect(result.matchMethod).toBe('unmatched');
    });
  });

  describe('Malformed LLM Responses & Validation Rules', () => {
    it('rejects unknown/invalid profile keys returned by LLM provider', async () => {
      mockProvider.setSimulatedResponse({
        profileKey: 'invalid.category.fake_key',
        confidence: 0.95,
      });

      const field: ExtractedField = {
        id: 'f_invalid_key',
        label: 'Arbitrary question',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await semanticMatcher.match(field, flattened);
      expect(result.profileKey).toBeNull();
      expect(result.matchMethod).toBe('unmatched');
    });

    it('rejects low confidence mappings (< 0.70 threshold)', async () => {
      mockProvider.setSimulatedResponse({
        profileKey: 'contact.email',
        confidence: 0.50, // Below 0.70 threshold
      });

      const field: ExtractedField = {
        id: 'f_low_conf',
        label: 'Some vague inquiry',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await semanticMatcher.match(field, flattened);
      expect(result.profileKey).toBeNull();
      expect(result.matchMethod).toBe('unmatched');
    });

    it('handles out-of-bounds confidence values gracefully (> 1.0 or < 0)', async () => {
      mockProvider.setSimulatedResponse({
        profileKey: 'contact.email',
        confidence: 2.5, // Invalid confidence
      });

      const field: ExtractedField = {
        id: 'f_oob_conf',
        label: 'Email inquiry',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await semanticMatcher.match(field, flattened);
      expect(result.profileKey).toBeNull();
    });

    it('falls back safely on LLM provider network errors', async () => {
      mockProvider.setSimulatedFailure(true);

      const field: ExtractedField = {
        id: 'f_fail',
        label: 'What is your email address?',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await semanticMatcher.match(field, flattened);
      expect(result.profileKey).toBeNull();
      expect(result.matchMethod).toBe('unmatched');
    });
  });

  describe('Context Isolation', () => {
    it('ensures profile values are retrieved from profile store, not LLM', async () => {
      mockProvider.setSimulatedResponse({
        profileKey: 'contact.email',
        confidence: 0.96,
        reasoning: 'The question asks for contact email address',
      });

      const field: ExtractedField = {
        id: 'f_iso',
        label: 'What email address should we use to contact you?',
        type: 'text',
        required: true,
        element: {} as HTMLElement,
      };

      const result = await semanticMatcher.match(field, flattened);
      expect(result.profileKey).toBe('contact.email');
      // Value must be sourced from user profile, never from LLM response payload
      expect(result.value).toBe('vikas@example.com');
    });
  });
});
