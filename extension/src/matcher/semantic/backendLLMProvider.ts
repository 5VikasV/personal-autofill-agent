import { LLMProvider, LLMProviderResponse, ProfileKeyDescriptor } from './types';

export class BackendLLMProvider implements LLMProvider {
  name = 'BackendLLMProvider';
  private backendUrl: string;

  constructor(backendUrl = 'http://localhost:8000/api/match/semantic') {
    this.backendUrl = backendUrl;
  }

  async matchFieldLabel(
    label: string,
    allowedKeys: ProfileKeyDescriptor[]
  ): Promise<LLMProviderResponse> {
    try {
      const response = await fetch(this.backendUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          field_label: label,
          allowed_keys: allowedKeys,
        }),
      });

      if (!response.ok) {
        throw new Error(`Backend HTTP error ${response.status}`);
      }

      const data = await response.json();
      return {
        profileKey: data.profile_key || data.profileKey || null,
        confidence: typeof data.confidence === 'number' ? data.confidence : 0,
        reasoning: data.reasoning || '',
      };
    } catch (err) {
      throw new Error(`Backend LLM request failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
