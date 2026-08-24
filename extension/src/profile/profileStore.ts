import { PersonalProfile } from '../../../shared/schemas/profile';
import { DEFAULT_PROFILE } from './defaultProfile';

const PROFILE_STORAGE_KEY = 'user_personal_profile';

export class ProfileStore {
  private inMemoryProfile: PersonalProfile | null = null;

  async getProfile(): Promise<PersonalProfile> {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => {
        chrome.storage.local.get([PROFILE_STORAGE_KEY], (result) => {
          if (result && result[PROFILE_STORAGE_KEY]) {
            resolve(result[PROFILE_STORAGE_KEY] as PersonalProfile);
          } else {
            // Save default profile if none exists
            this.saveProfile(DEFAULT_PROFILE).then(() => resolve(DEFAULT_PROFILE));
          }
        });
      });
    } else {
      // Fallback for tests or standard web contexts
      if (typeof localStorage !== 'undefined') {
        const item = localStorage.getItem(PROFILE_STORAGE_KEY);
        if (item) {
          try {
            return JSON.parse(item);
          } catch {
            // ignore
          }
        }
        localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(DEFAULT_PROFILE));
      }
      if (!this.inMemoryProfile) {
        this.inMemoryProfile = { ...DEFAULT_PROFILE };
      }
      return this.inMemoryProfile;
    }
  }

  async saveProfile(profile: PersonalProfile): Promise<void> {
    this.inMemoryProfile = profile;
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => {
        chrome.storage.local.set({ [PROFILE_STORAGE_KEY]: profile }, () => resolve());
      });
    } else if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    }
  }

  async resetToDefault(): Promise<PersonalProfile> {
    await this.saveProfile(DEFAULT_PROFILE);
    return DEFAULT_PROFILE;
  }
}

export const profileStore = new ProfileStore();
