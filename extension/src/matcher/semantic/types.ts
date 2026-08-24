export interface ProfileKeyDescriptor {
  key: string;
  description: string;
  category: string;
}

export interface LLMProviderResponse {
  profileKey: string | null;
  confidence: number;
  reasoning?: string;
}

export interface LLMProvider {
  name: string;
  matchFieldLabel(
    label: string,
    allowedKeys: ProfileKeyDescriptor[]
  ): Promise<LLMProviderResponse>;
}
