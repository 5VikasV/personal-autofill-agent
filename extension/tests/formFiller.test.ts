import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FormFiller } from '../src/content/filler/formFiller';
import { ExtractedField } from '../src/content/extractor/types';
import { FieldMatchResult } from '../src/matcher/types';

describe('FormFiller', () => {
  let filler: FormFiller;

  beforeEach(() => {
    filler = new FormFiller();
    document.body.innerHTML = '';
  });

  it('fills text input elements and dispatches input, change, and blur events', () => {
    const input = document.createElement('input');
    input.type = 'text';
    document.body.appendChild(input);

    const inputSpy = vi.fn();
    const changeSpy = vi.fn();
    const blurSpy = vi.fn();

    input.addEventListener('input', inputSpy);
    input.addEventListener('change', changeSpy);
    input.addEventListener('blur', blurSpy);

    const field: ExtractedField = {
      id: 'f1',
      label: 'Email',
      type: 'text',
      required: true,
      element: input,
    };

    const matches: FieldMatchResult[] = [
      {
        fieldId: 'f1',
        fieldLabel: 'Email',
        profileKey: 'contact.email',
        confidence: 1.0,
        matchMethod: 'exact_alias',
        value: 'vikas@example.com',
      },
    ];

    const report = filler.fillForm([field], matches);

    expect(report.filledCount).toBe(1);
    expect(input.value).toBe('vikas@example.com');
    expect(inputSpy).toHaveBeenCalledTimes(1);
    expect(changeSpy).toHaveBeenCalledTimes(1);
    expect(blurSpy).toHaveBeenCalledTimes(1);
  });

  it('skips unknown fields (no profile key match)', () => {
    const input = document.createElement('input');
    input.value = 'original';
    document.body.appendChild(input);

    const field: ExtractedField = {
      id: 'f_unknown',
      label: 'Unknown Field',
      type: 'text',
      required: false,
      element: input,
    };

    const matches: FieldMatchResult[] = [
      {
        fieldId: 'f_unknown',
        fieldLabel: 'Unknown Field',
        profileKey: null,
        confidence: 0,
        matchMethod: 'unmatched',
        value: null,
      },
    ];

    const report = filler.fillForm([field], matches);

    expect(report.filledCount).toBe(0);
    expect(report.skippedCount).toBe(1);
    expect(input.value).toBe('original');
  });

  it('skips matched fields when profile value is null or empty', () => {
    const input = document.createElement('input');
    input.value = '';
    document.body.appendChild(input);

    const field: ExtractedField = {
      id: 'f_empty_val',
      label: 'LinkedIn URL',
      type: 'text',
      required: false,
      element: input,
    };

    const matches: FieldMatchResult[] = [
      {
        fieldId: 'f_empty_val',
        fieldLabel: 'LinkedIn URL',
        profileKey: 'social.linkedin',
        confidence: 1.0,
        matchMethod: 'exact_alias',
        value: null, // missing profile value
      },
    ];

    const report = filler.fillForm([field], matches);

    expect(report.filledCount).toBe(0);
    expect(report.skippedCount).toBe(1);
    expect(input.value).toBe('');
  });

  it('clicks radio button element matching value', () => {
    const container = document.createElement('div');
    const radioMale = document.createElement('div');
    radioMale.setAttribute('role', 'radio');
    radioMale.setAttribute('aria-label', 'Male');

    const radioFemale = document.createElement('div');
    radioFemale.setAttribute('role', 'radio');
    radioFemale.setAttribute('aria-label', 'Female');

    const maleClickSpy = vi.fn();
    radioMale.addEventListener('click', maleClickSpy);

    container.appendChild(radioMale);
    container.appendChild(radioFemale);
    document.body.appendChild(container);

    const field: ExtractedField = {
      id: 'f_radio',
      label: 'Gender',
      type: 'radio',
      required: false,
      element: container,
      containerElement: container,
      options: [
        { label: 'Male', value: 'Male', element: radioMale },
        { label: 'Female', value: 'Female', element: radioFemale },
      ],
    };

    const matches: FieldMatchResult[] = [
      {
        fieldId: 'f_radio',
        fieldLabel: 'Gender',
        profileKey: 'personal.gender',
        confidence: 0.95,
        matchMethod: 'exact_alias',
        value: 'Male',
      },
    ];

    const report = filler.fillForm([field], matches);

    expect(report.filledCount).toBe(1);
    expect(maleClickSpy).toHaveBeenCalledTimes(1);
  });
});
