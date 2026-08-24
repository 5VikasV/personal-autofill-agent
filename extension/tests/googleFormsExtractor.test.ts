import { describe, it, expect, beforeEach } from 'vitest';
import { GoogleFormsAdapter } from '../src/content/extractor/googleFormsAdapter';

describe('GoogleFormsAdapter', () => {
  let adapter: GoogleFormsAdapter;

  beforeEach(() => {
    adapter = new GoogleFormsAdapter();
    document.body.innerHTML = '';
  });

  it('detects Google Forms document', () => {
    document.body.innerHTML = '<form action="https://docs.google.com/forms/d/e/123/formResponse"></form>';
    expect(adapter.canHandle(document)).toBe(true);
  });

  it('extracts Google Forms text, paragraph, radio, checkbox, and date fields', () => {
    document.body.innerHTML = `
      <div role="listitem" data-item-id="q1">
        <div role="heading">Full Name *</div>
        <input type="text" class="whsOnd" value="" />
      </div>

      <div role="listitem" data-item-id="q2">
        <div role="heading">Email Address *</div>
        <input type="text" class="whsOnd" value="existing@test.com" />
      </div>

      <div role="listitem" data-item-id="q3">
        <div role="heading">About Yourself</div>
        <textarea class="KHwjLf"></textarea>
      </div>

      <div role="listitem" data-item-id="q4">
        <div role="heading">Gender</div>
        <div role="radiogroup">
          <div role="radio" aria-label="Male" aria-checked="false">Male</div>
          <div role="radio" aria-label="Female" aria-checked="true">Female</div>
        </div>
      </div>

      <div role="listitem" data-item-id="q5">
        <div role="heading">Hobbies</div>
        <div role="checkbox" aria-label="Coding" aria-checked="true">Coding</div>
        <div role="checkbox" aria-label="Gaming" aria-checked="false">Gaming</div>
      </div>

      <div role="listitem" data-item-id="q6">
        <div role="heading">Date of Birth</div>
        <input type="date" value="2000-01-01" />
      </div>
    `;

    const fields = adapter.extractFields(document);
    expect(fields).toHaveLength(6);

    // q1: Full Name
    expect(fields[0].label).toBe('Full Name');
    expect(fields[0].required).toBe(true);
    expect(fields[0].type).toBe('text');

    // q2: Email Address
    expect(fields[1].label).toBe('Email Address');
    expect(fields[1].currentValue).toBe('existing@test.com');

    // q3: Paragraph
    expect(fields[2].label).toBe('About Yourself');
    expect(fields[2].type).toBe('paragraph');

    // q4: Radio
    expect(fields[3].label).toBe('Gender');
    expect(fields[3].type).toBe('radio');
    expect(fields[3].options).toHaveLength(2);
    expect(fields[3].currentValue).toBe('Female');

    // q5: Checkbox
    expect(fields[4].label).toBe('Hobbies');
    expect(fields[4].type).toBe('checkbox');
    expect(fields[4].currentValue).toEqual(['Coding']);

    // q6: Date
    expect(fields[5].label).toBe('Date of Birth');
    expect(fields[5].type).toBe('date');
  });
});
