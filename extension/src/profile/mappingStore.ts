import { normalizeText } from '../matcher/normalize';
import { VALID_PROFILE_KEY_SET } from '../matcher/semantic/profileKeyRegistry';

const MAPPINGS_KEY = 'learned_field_mappings';
export type LearnedMappings = Record<string, string>;

export class MappingStore {
  async getMappings(): Promise<LearnedMappings> {
    const result = await chrome.storage.local.get(MAPPINGS_KEY);
    const mappings = result[MAPPINGS_KEY];
    return mappings && typeof mappings === 'object' ? mappings as LearnedMappings : {};
  }

  async save(label: string, profileKey: string): Promise<void> {
    const normalized = normalizeText(label);
    if (!normalized || !VALID_PROFILE_KEY_SET.has(profileKey)) throw new Error('Invalid learned mapping');
    const mappings = await this.getMappings();
    await chrome.storage.local.set({ [MAPPINGS_KEY]: { ...mappings, [normalized]: profileKey } });
  }

  async remove(label: string): Promise<void> {
    const mappings = await this.getMappings();
    delete mappings[normalizeText(label)];
    await chrome.storage.local.set({ [MAPPINGS_KEY]: mappings });
  }
}
