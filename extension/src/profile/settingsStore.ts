export interface AutofillSettings {
  semanticEnabled: boolean;
  semanticEndpoint: string;
}

const SETTINGS_KEY = 'autofill_settings';
const DEFAULT_SETTINGS: AutofillSettings = { semanticEnabled: false, semanticEndpoint: '' };

export class SettingsStore {
  async get(): Promise<AutofillSettings> {
    const result = await chrome.storage.local.get(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...(result[SETTINGS_KEY] as Partial<AutofillSettings> | undefined) };
  }
  async save(settings: AutofillSettings): Promise<void> {
    await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
  }
}
