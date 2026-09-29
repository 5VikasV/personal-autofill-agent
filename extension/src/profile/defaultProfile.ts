import { PersonalProfile, FlattenedProfile } from '../../../shared/schemas/profile';

export const DEFAULT_PROFILE: PersonalProfile = {
  personal: {
    first_name: 'Vikas', last_name: 'V', full_name: 'Vikas V', date_of_birth: '2004-05-15', age: 20,
  },
  contact: {
    email: 'vikas@example.com', phone: '+919876543210',
  },
  address: {
    street: '123 Tech Park Road', city: 'Bengaluru', state: 'Karnataka', country: 'India', postal_code: '560103', full: '123 Tech Park Road, Bengaluru, Karnataka 560103, India',
  },
  education: {
    college: 'New Horizon College of Engineering', degree: 'B.Tech', branch: 'Artificial Intelligence and Machine Learning', graduation_year: 2026,
  },
  social: {
    linkedin: 'https://linkedin.com/in/vikas-v', github: 'https://github.com/vikas-v', portfolio: 'https://vikas-v.dev',
  },
  work: {
    company: 'Tech Solutions Inc', job_title: 'Software Engineering Intern', experience_years: 1,
  },
};

/** Empty first-run profile. DEFAULT_PROFILE is retained solely as a fixture for tests/examples. */
export const EMPTY_PROFILE: PersonalProfile = {
  personal: { first_name: null, last_name: null, full_name: null, date_of_birth: null, age: null },
  contact: { email: null, phone: null },
  address: { street: null, city: null, state: null, country: null, postal_code: null, full: null },
  education: { college: null, degree: null, branch: null, graduation_year: null },
  social: { linkedin: null, github: null, portfolio: null },
  work: { company: null, job_title: null, experience_years: null },
};

/**
 * Flattens a nested profile object into dot-notation key value pairs.
 * E.g. { personal: { full_name: "Vikas V" } } => { "personal.full_name": "Vikas V" }
 */
export function flattenProfile(profile: PersonalProfile): FlattenedProfile {
  const result: FlattenedProfile = {};
  for (const [category, fields] of Object.entries(profile)) {
    if (fields && typeof fields === 'object') {
      for (const [key, value] of Object.entries(fields)) {
        result[`${category}.${key}`] = value as string | number | boolean | null;
      }
    }
  }
  return result;
}

/**
 * Unflattens dot-notation key value pairs back into a nested PersonalProfile.
 */
export function unflattenProfile(flattened: FlattenedProfile): PersonalProfile {
  const profile: PersonalProfile = JSON.parse(JSON.stringify(EMPTY_PROFILE));
  
  for (const [dotKey, value] of Object.entries(flattened)) {
    const parts = dotKey.split('.');
    if (parts.length === 2) {
      const [category, key] = parts as [keyof PersonalProfile, string];
      if (profile[category] && key in profile[category]) {
        (profile[category] as Record<string, unknown>)[key] = value;
      }
    }
  }
  return profile;
}
