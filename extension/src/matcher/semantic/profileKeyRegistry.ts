import { ProfileKeyDescriptor } from './types';

export const ALLOWED_PROFILE_KEYS: ProfileKeyDescriptor[] = [
  { key: 'personal.full_name', description: "The applicant's official full legal name", category: 'personal' },
  { key: 'personal.first_name', description: "The applicant's given/first name", category: 'personal' },
  { key: 'personal.last_name', description: "The applicant's family/last name or surname", category: 'personal' },
  { key: 'personal.date_of_birth', description: "The applicant's birth date (YYYY-MM-DD)", category: 'personal' },
  { key: 'personal.age', description: "The applicant's age in years", category: 'personal' },

  { key: 'contact.email', description: "The applicant's primary contact email address", category: 'contact' },
  { key: 'contact.phone', description: "The applicant's primary mobile/telephone contact number", category: 'contact' },

  { key: 'address.street', description: "The applicant's street address line", category: 'address' },
  { key: 'address.city', description: "The applicant's city or town of residence", category: 'address' },
  { key: 'address.state', description: "The applicant's state or province of residence", category: 'address' },
  { key: 'address.country', description: "The applicant's country of residence", category: 'address' },
  { key: 'address.postal_code', description: "The applicant's postal or ZIP code", category: 'address' },
  { key: 'address.full', description: "The applicant's complete residential or mailing address", category: 'address' },

  { key: 'education.college', description: "The educational institution/college/university the applicant attends", category: 'education' },
  { key: 'education.degree', description: "The degree program or qualification earned/pursued by applicant", category: 'education' },
  { key: 'education.branch', description: "The academic major, field of study, or specialization", category: 'education' },
  { key: 'education.graduation_year', description: "The applicant's graduation or passing year", category: 'education' },

  { key: 'social.linkedin', description: "The applicant's LinkedIn profile URL", category: 'social' },
  { key: 'social.github', description: "The applicant's GitHub profile URL", category: 'social' },
  { key: 'social.portfolio', description: "The applicant's personal portfolio or website URL", category: 'social' },

  { key: 'work.company', description: "The applicant's current employer or company organization name", category: 'work' },
  { key: 'work.job_title', description: "The applicant's professional designation or job title", category: 'work' },
  { key: 'work.experience_years', description: "The applicant's total years of work experience", category: 'work' },
];

export const VALID_PROFILE_KEY_SET = new Set(ALLOWED_PROFILE_KEYS.map((k) => k.key));
