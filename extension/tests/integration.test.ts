import { describe, it, expect, beforeEach } from 'vitest';
import { extractFormFields } from '../src/content/extractor/formAdapter';
import { matchFields } from '../src/matcher/deterministicMatcher';
import { FormFiller } from '../src/content/filler/formFiller';
import { PersonalProfile } from '../../shared/schemas/profile';

describe('Real Manual Integration Test Suite', () => {
  const sampleProfile: PersonalProfile = {
    personal: {
      full_name: 'Vikas V',
      first_name: 'Vikas',
      last_name: 'V',
      date_of_birth: '2004-05-15',
      age: 20,
    },
    contact: {
      email: 'vikas@example.com',
      phone: '+919876543210',
    },
    address: {
      street: '123 Tech Park Road',
      city: 'Bengaluru',
      state: 'Karnataka',
      country: 'India',
      postal_code: '560103',
      full: '123 Tech Park Road, Bengaluru, Karnataka 560103, India',
    },
    education: {
      college: 'New Horizon College of Engineering',
      degree: 'B.Tech',
      branch: 'Artificial Intelligence and Machine Learning',
      graduation_year: 2026,
    },
    social: {
      linkedin: 'https://linkedin.com/in/vikas-v',
      github: 'https://github.com/vikas-v',
      portfolio: null, // Missing profile value
    },
    work: {
      company: 'Tech Solutions Inc',
      job_title: 'Software Engineer',
      experience_years: 2,
    },
  };

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="form-root">
        <!-- 1. Short Answer Text (Required) -->
        <div role="listitem" data-item-id="q1">
          <div role="heading">Full Name <span aria-label="Required field">*</span></div>
          <input type="text" class="whsOnd" value="" />
        </div>

        <!-- 2. Email (Required) -->
        <div role="listitem" data-item-id="q2">
          <div role="heading">Email Address <span aria-label="Required field">*</span></div>
          <input type="text" class="whsOnd" value="" />
        </div>

        <!-- 3. Paragraph (Optional) -->
        <div role="listitem" data-item-id="q3">
          <div role="heading">Full Residential Address</div>
          <textarea class="KHwjLf"></textarea>
        </div>

        <!-- 4. Number (Optional) -->
        <div role="listitem" data-item-id="q4">
          <div role="heading">Age in Years</div>
          <input type="number" class="whsOnd" value="" />
        </div>

        <!-- 5. Date (Required) -->
        <div role="listitem" data-item-id="q5">
          <div role="heading">Date of Birth <span aria-label="Required field">*</span></div>
          <input type="date" value="" />
        </div>

        <!-- 6. Multiple Choice / Radio (Required) -->
        <div role="listitem" data-item-id="q6">
          <div role="heading">Degree <span aria-label="Required field">*</span></div>
          <div role="radiogroup">
            <div role="radio" aria-label="B.Tech" aria-checked="false">B.Tech</div>
            <div role="radio" aria-label="M.Tech" aria-checked="false">M.Tech</div>
            <div role="radio" aria-label="B.Sc" aria-checked="false">B.Sc</div>
          </div>
        </div>

        <!-- 7. Checkbox (Optional) -->
        <div role="listitem" data-item-id="q7">
          <div role="heading">College Name</div>
          <input type="text" class="whsOnd" value="" />
        </div>

        <!-- 8. Dropdown (Optional) -->
        <div role="listitem" data-item-id="q8">
          <div role="heading">State</div>
          <div role="listbox" data-value="">
            <div role="option" data-value="Karnataka">Karnataka</div>
            <div role="option" data-value="Tamil Nadu">Tamil Nadu</div>
          </div>
        </div>

        <!-- 9. Unknown Field (Should remain untouched) -->
        <div role="listitem" data-item-id="q9">
          <div role="heading">Father's Designation</div>
          <input type="text" class="whsOnd" value="" />
        </div>

        <!-- 10. Missing Profile Data Field (Should remain untouched) -->
        <div role="listitem" data-item-id="q10">
          <div role="heading">Portfolio URL</div>
          <input type="text" class="whsOnd" value="" />
        </div>

        <!-- Submit Button (Should NEVER be auto-clicked) -->
        <button id="submit-btn" type="button">Submit Form</button>
      </div>
    `;

    // Radio click behavior simulator (mimicking Google Forms JS behavior)
    document.querySelectorAll<HTMLElement>('div[role="radio"]').forEach((radio) => {
      radio.addEventListener('click', () => {
        const group = radio.closest('div[role="radiogroup"]');
        group?.querySelectorAll('div[role="radio"]').forEach((r) => r.setAttribute('aria-checked', 'false'));
        radio.setAttribute('aria-checked', 'true');
      });
    });
  });

  it('runs complete end-to-end extraction, matching, and autofill flow', () => {
    // 1. Extraction
    const fields = extractFormFields(document);
    expect(fields).toHaveLength(10);

    // 2. Matching
    const matches = matchFields(fields, sampleProfile);
    expect(matches).toHaveLength(10);

    // 3. AutoFill
    const filler = new FormFiller();
    const report = filler.fillForm(fields, matches);

    // 4. Verifications
    // Short Answer
    const nameInput = document.querySelector<HTMLInputElement>('div[data-item-id="q1"] input')!;
    expect(nameInput.value).toBe('Vikas V');

    // Email
    const emailInput = document.querySelector<HTMLInputElement>('div[data-item-id="q2"] input')!;
    expect(emailInput.value).toBe('vikas@example.com');

    // Paragraph
    const addrTextarea = document.querySelector<HTMLTextAreaElement>('div[data-item-id="q3"] textarea')!;
    expect(addrTextarea.value).toBe('123 Tech Park Road, Bengaluru, Karnataka 560103, India');

    // Number
    const ageInput = document.querySelector<HTMLInputElement>('div[data-item-id="q4"] input')!;
    expect(ageInput.value).toBe('20');

    // Date
    const dobInput = document.querySelector<HTMLInputElement>('div[data-item-id="q5"] input')!;
    expect(dobInput.value).toBe('2004-05-15');

    // Radio
    const btechRadio = document.querySelector<HTMLElement>('div[data-item-id="q6"] div[aria-label="B.Tech"]')!;
    expect(btechRadio.getAttribute('aria-checked')).toBe('true');

    // College Name
    const collegeInput = document.querySelector<HTMLInputElement>('div[data-item-id="q7"] input')!;
    expect(collegeInput.value).toBe('New Horizon College of Engineering');

    // Unknown Field
    const unknownInput = document.querySelector<HTMLInputElement>('div[data-item-id="q9"] input')!;
    expect(unknownInput.value).toBe('');

    // Missing Profile Data Field
    const missingInput = document.querySelector<HTMLInputElement>('div[data-item-id="q10"] input')!;
    expect(missingInput.value).toBe('');

    // Filled summary check
    // Existing values are preserved rather than overwritten.
    expect(report.filledCount).toBe(7);
    expect(report.skippedCount).toBe(3);
  });
});
