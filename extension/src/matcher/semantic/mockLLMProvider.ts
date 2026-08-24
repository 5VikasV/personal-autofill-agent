import { LLMProvider, LLMProviderResponse, ProfileKeyDescriptor } from './types';

export class MockLLMProvider implements LLMProvider {
  name = 'MockLLMProvider';
  private shouldFail = false;
  private customResponse: LLMProviderResponse | null = null;

  setSimulatedFailure(fail: boolean) {
    this.shouldFail = fail;
  }

  setSimulatedResponse(response: LLMProviderResponse | null) {
    this.customResponse = response;
  }

  async matchFieldLabel(
    label: string,
    allowedKeys: ProfileKeyDescriptor[]
  ): Promise<LLMProviderResponse> {
    if (this.shouldFail) {
      throw new Error('Mock LLM Provider service unavailable');
    }

    if (this.customResponse) {
      return this.customResponse;
    }

    const norm = label.toLowerCase().trim();
    const validKeySet = new Set(allowedKeys.map((k) => k.key));

    // Entity confusion check: if label asks for relative/emergency contact, return null
    if (/(father|mother|parent|guardian|spouse|emergency)/i.test(norm)) {
      return {
        profileKey: null,
        confidence: 0.1,
        reasoning: 'Field asks for third-party entity information, not the applicant',
      };
    }

    // Semantic matching logic for complex natural language questions
    let key: string | null = null;
    let confidence = 0.95;

    if (norm.includes('email') || norm.includes('reach you by mail')) {
      key = 'contact.email';
    } else if (norm.includes('phone') || norm.includes('reach you by phone') || norm.includes('mobile')) {
      key = 'contact.phone';
    } else if (norm.includes('name') || norm.includes('address you')) {
      key = 'personal.full_name';
    } else if (norm.includes('live') || norm.includes('reside') || norm.includes('residential location')) {
      key = 'address.full';
    } else if (norm.includes('institution') || norm.includes('university') || norm.includes('studying at')) {
      key = 'education.college';
    }

    if (key && validKeySet.has(key)) {
      return {
        profileKey: key,
        confidence,
        reasoning: `Semantic mapping for label "${label}"`,
      };
    }

    return {
      profileKey: null,
      confidence: 0,
      reasoning: 'No semantic match found',
    };
  }
}
