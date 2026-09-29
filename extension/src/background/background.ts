import { ProfileStore } from '../profile/profileStore';
import { MappingStore } from '../profile/mappingStore';
import { SettingsStore } from '../profile/settingsStore';
import { PipelineMatcher } from '../matcher/pipelineMatcher';
import { BackendLLMProvider } from '../matcher/semantic/backendLLMProvider';
import { normalizeText } from '../matcher/normalize';
import { VALID_PROFILE_KEY_SET } from '../matcher/semantic/profileKeyRegistry';
import { FieldMatchResult } from '../matcher/types';
import { ExtractedField } from '../content/extractor/types';
import { flattenProfile } from '../profile/defaultProfile';
import { isSensitiveField } from '../security/sensitive';

const profileStore = new ProfileStore();
const mappingStore = new MappingStore();
const settingsStore = new SettingsStore();

console.log('[Personal Autofill Agent] Background Service Worker initialized.');

chrome.runtime.onInstalled.addListener(() => {
  console.log('[Personal Autofill Agent] Extension installed successfully.');
});

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (request.type !== 'SCAN_ACTIVE_FORM') return;
  void scanActiveForm().then(sendResponse).catch((error: unknown) => sendResponse({
    success: false,
    error: error instanceof Error ? error.message : 'Unable to scan form',
  }));
  return true;
});

async function scanActiveForm(): Promise<{ success: boolean; fieldsCount?: number; matches?: FieldMatchResult[]; error?: string }> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return { success: false, error: 'No active browser tab detected' };
  const extracted = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_FORM' }) as {
    success: boolean; fields?: Omit<ExtractedField, 'element'>[]; fieldsCount?: number; error?: string;
  };
  if (!extracted?.success || !extracted.fields) return { success: false, error: extracted?.error || 'Unable to extract form fields' };

  const [profile, mappings, settings] = await Promise.all([profileStore.getProfile(), mappingStore.getMappings(), settingsStore.get()]);
  const provider = settings.semanticEnabled && settings.semanticEndpoint ? new BackendLLMProvider(settings.semanticEndpoint) : null;
  const pipeline = new PipelineMatcher(provider);
  const fields = extracted.fields as ExtractedField[];
  const flattened = flattenProfile(profile);
  const matches = await Promise.all(fields.map(async (field) => {
    const learnedKey = mappings[normalizeText(field.label)];
    if (learnedKey && VALID_PROFILE_KEY_SET.has(learnedKey) && !isSensitiveField(field.label) && !isSensitiveField(learnedKey)) {
      const value = flattened[learnedKey];
      return {
        fieldId: field.id, fieldLabel: field.label, profileKey: learnedKey, confidence: 1,
        matchMethod: 'learned_mapping' as const,
        value: value === undefined ? null : value,
      };
    }
    return pipeline.matchFieldInPipeline(field, profile);
  }));
  return { success: true, fieldsCount: extracted.fieldsCount, matches };
}
