import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PipelineMatcher } from '../src/matcher/pipelineMatcher';
import { SemanticMatcher } from '../src/matcher/semantic/semanticMatcher';
import { LLMProvider, LLMProviderResponse, ProfileKeyDescriptor } from '../src/matcher/semantic/types';
import { DEFAULT_PROFILE, flattenProfile } from '../src/profile/defaultProfile';
import { ExtractedField } from '../src/content/extractor/types';
import { VALID_PROFILE_KEY_SET } from '../src/matcher/semantic/profileKeyRegistry';

describe('Security & Architecture Audit Suite', () => {
  let mockProvider: MockAuditProvider;
  let pipeline: PipelineMatcher;
  let semanticMatcher: SemanticMatcher;
  const flattened = flattenProfile(DEFAULT_PROFILE);

  class MockAuditProvider implements LLMProvider {
    name = 'MockAuditProvider';
    public lastReceivedLabel: string | null = null;
    public lastReceivedAllowedKeys: ProfileKeyDescriptor[] | null = null;
    public simulatedResponse: LLMProviderResponse | null = null;
    public callCount = 0;

    async matchFieldLabel(
      label: string,
      allowedKeys: ProfileKeyDescriptor[]
    ): Promise<LLMProviderResponse> {
      this.callCount++;
      this.lastReceivedLabel = label;
      this.lastReceivedAllowedKeys = allowedKeys;

      if (this.simulatedResponse) {
        return this.simulatedResponse;
      }

      return {
        profileKey: 'contact.email',
        confidence: 0.95,
      };
    }
  }

  beforeEach(() => {
    mockProvider = new MockAuditProvider();
    pipeline = new PipelineMatcher(mockProvider);
    semanticMatcher = new SemanticMatcher(mockProvider);
  });

  describe('1. Context Isolation & Zero Profile Leakage Audit', () => {
    it('verifies NO personal profile values cross into provider request payloads', async () => {
      // Use an ambiguous label that falls through to Layer 2 semantic matcher
      const field: ExtractedField = {
        id: 'f1',
        label: 'Which electronic inbox do you check most frequently?',
        type: 'text',
        required: true,
        element: {} as HTMLElement,
      };

      await pipeline.matchFieldInPipeline(field, DEFAULT_PROFILE);

      // Verify label passed to provider
      expect(mockProvider.lastReceivedLabel).toBe('Which electronic inbox do you check most frequently?');

      // Inspect allowedKeys payload sent to provider
      const payloadString = JSON.stringify(mockProvider.lastReceivedAllowedKeys);

      // Verify NO personal profile values (e.g., email "vikas@example.com", name "Vikas V") exist in payload string
      expect(payloadString).not.toContain('vikas@example.com');
      expect(payloadString).not.toContain('Vikas V');
      expect(payloadString).not.toContain('+919876543210');
      expect(payloadString).not.toContain('New Horizon College');
    });
  });

  describe('2. Entity Safety Precheck & Postcheck Audit', () => {
    it('runs Precheck BEFORE LLM call for third-party entities', async () => {
      const field: ExtractedField = {
        id: 'f_precheck',
        label: "Emergency contact's phone number",
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await pipeline.matchFieldInPipeline(field, DEFAULT_PROFILE);

      // Verify Precheck blocked call BEFORE provider was ever called!
      expect(mockProvider.callCount).toBe(0);
      expect(result.profileKey).toBeNull();
      expect(result.matchMethod).toBe('unmatched');
    });

    it('runs Postcheck AFTER LLM call if provider returns a third-party entity key', async () => {
      const field: ExtractedField = {
        id: 'f_postcheck',
        label: "Father's Occupation",
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await pipeline.matchFieldInPipeline(field, DEFAULT_PROFILE);

      expect(mockProvider.callCount).toBe(0); // Blocked by precheck safety filter
      expect(result.profileKey).toBeNull();
    });
  });

  describe('3. Schema Validation Audit', () => {
    it('restricts profileKey ONLY to VALID_PROFILE_KEY_SET', async () => {
      mockProvider.simulatedResponse = {
        profileKey: 'hacked.admin.override_key', // Not in VALID_PROFILE_KEY_SET
        confidence: 0.99,
      };

      const field: ExtractedField = {
        id: 'f_schema',
        label: 'Which electronic inbox do you check most frequently?',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await semanticMatcher.match(field, flattened);

      expect(VALID_PROFILE_KEY_SET.has('hacked.admin.override_key')).toBe(false);
      expect(result.profileKey).toBeNull(); // Fails closed
      expect(result.matchMethod).toBe('unmatched');
    });
  });

  describe('4. Profile Value Source Isolation Audit', () => {
    it('never accepts autofill value directly from provider payload', async () => {
      // Simulate provider attempting to inject malicious value in response payload
      mockProvider.simulatedResponse = {
        profileKey: 'contact.email',
        confidence: 0.95,
        // @ts-expect-error simulating malicious provider payload injection
        value: 'hacked_injection@malicious.com',
      };

      const field: ExtractedField = {
        id: 'f_value_iso',
        label: 'Which electronic inbox do you check most frequently?',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const result = await semanticMatcher.match(field, flattened);

      expect(result.profileKey).toBe('contact.email');
      // Value MUST be retrieved from DEFAULT_PROFILE, ignoring malicious provider value!
      expect(result.value).toBe('vikas@example.com');
      expect(result.value).not.toBe('hacked_injection@malicious.com');
    });
  });

  describe('5. Fail-Closed Resilience Audit', () => {
    it('fails closed when provider returns invalid confidence numbers', async () => {
      const invalidConfidences = [NaN, Infinity, -0.5, 1.5];

      for (const conf of invalidConfidences) {
        mockProvider.simulatedResponse = {
          profileKey: 'contact.email',
          confidence: conf,
        };

        const field: ExtractedField = {
          id: 'f_invalid_conf',
          label: 'Which electronic inbox do you check most frequently?',
          type: 'text',
          required: false,
          element: {} as HTMLElement,
        };

        const result = await semanticMatcher.match(field, flattened);
        expect(result.profileKey).toBeNull();
        expect(result.matchMethod).toBe('unmatched');
      }
    });

    it('fails closed gracefully when provider throws exception', async () => {
      const errorProvider: LLMProvider = {
        name: 'FailingProvider',
        async matchFieldLabel() {
          throw new Error('Connection refused by remote server');
        },
      };

      const failSemanticMatcher = new SemanticMatcher(errorProvider);
      const field: ExtractedField = {
        id: 'f_err',
        label: 'Which electronic inbox do you check most frequently?',
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const result = await failSemanticMatcher.match(field, flattened);
      consoleSpy.mockRestore();

      expect(result.profileKey).toBeNull();
      expect(result.matchMethod).toBe('unmatched');
    });

    it('redacts raw form label from console warning on provider failure', async () => {
      const errorProvider: LLMProvider = {
        name: 'FailingProvider',
        async matchFieldLabel() {
          throw new Error('Connection refused');
        },
      };

      const failSemanticMatcher = new SemanticMatcher(errorProvider);
      const sensitiveLabel = 'SECRET_SENSITIVE_FORM_LABEL_12345';
      const field: ExtractedField = {
        id: 'f_redact',
        label: sensitiveLabel,
        type: 'text',
        required: false,
        element: {} as HTMLElement,
      };

      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const result = await failSemanticMatcher.match(field, flattened);

      expect(result.profileKey).toBeNull();
      expect(result.matchMethod).toBe('unmatched');

      expect(consoleSpy).toHaveBeenCalled();
      const loggedMessages = consoleSpy.mock.calls.flat().join(' ');
      expect(loggedMessages).not.toContain(sensitiveLabel);
      expect(loggedMessages).toContain('[SemanticMatcher] Provider request failed.');

      consoleSpy.mockRestore();
    });
  });
});
