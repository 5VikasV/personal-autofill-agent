import { describe, it, expect } from 'vitest';
import { DEFAULT_PROFILE, EMPTY_PROFILE, flattenProfile, unflattenProfile } from '../src/profile/defaultProfile';
import { ProfileStore } from '../src/profile/profileStore';

describe('Profile Operations', () => {
  it('flattens nested profile into dot-notation key value pairs', () => {
    const flattened = flattenProfile(DEFAULT_PROFILE);

    expect(flattened['personal.full_name']).toBe('Vikas V');
    expect(flattened['contact.email']).toBe('vikas@example.com');
    expect(flattened['education.college']).toBe('New Horizon College of Engineering');
    expect(flattened['personal.age']).toBe(20);
  });

  it('unflattens modified dot-notation keys back to nested PersonalProfile', () => {
    const flattened = flattenProfile(DEFAULT_PROFILE);
    flattened['personal.full_name'] = 'Vikas V Updated';

    const unflattened = unflattenProfile(flattened);

    expect(unflattened.personal.full_name).toBe('Vikas V Updated');
    expect(unflattened.contact.email).toBe('vikas@example.com');
  });

  it('stores and retrieves profile from ProfileStore', async () => {
    const store = new ProfileStore();
    const profile = await store.getProfile();

    expect(profile).toEqual(EMPTY_PROFILE);

    profile.personal.first_name = 'VikasNew';
    await store.saveProfile(profile);

    const retrieved = await store.getProfile();
    expect(retrieved.personal.first_name).toBe('VikasNew');
  });
});
