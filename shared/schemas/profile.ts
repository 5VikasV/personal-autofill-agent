export interface PersonalProfile {
  personal: {
    first_name: string | null;
    last_name: string | null;
    full_name: string | null;
    date_of_birth: string | null;
    age: number | null;
  };
  contact: {
    email: string | null;
    phone: string | null;
  };
  address: {
    street: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    postal_code: string | null;
    full: string | null;
  };
  education: {
    college: string | null;
    degree: string | null;
    branch: string | null;
    graduation_year: number | null;
  };
  social: {
    linkedin: string | null;
    github: string | null;
    portfolio: string | null;
  };
  work: {
    company: string | null;
    job_title: string | null;
    experience_years: number | null;
  };
}

export type ProfileCategory = keyof PersonalProfile;

/**
 * Utility to flatten profile into key-value map with dot-notation keys
 * e.g., "contact.email" -> "vikas@example.com"
 */
export type ProfileDotKey = `${ProfileCategory}.${string}`;

export interface FlattenedProfile {
  [key: string]: string | number | boolean | null;
}
