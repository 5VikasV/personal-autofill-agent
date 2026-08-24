import { FormAdapter, ExtractedField, FieldOption } from './types';

/**
 * Selector Registry for Google Forms DOM Extraction
 * Centralizes all selectors, prioritizing semantic accessibility attributes (ARIA roles/labels)
 * and providing fallback CSS classes.
 */
export const GOOGLE_FORMS_SELECTORS = {
  detectionForm: 'form[action*="docs.google.com/forms"], .freebirdFormviewqaFormviewDocumentContent',
  container: 'div[role="listitem"], .geFormAutomationContainer, .freebirdFormviewerComponentsQuestionBaseRoot',
  heading: 'div[role="heading"], .M7eF9, .HoLifd, .geFormAutomationQuestionTitle, .freebirdFormviewerComponentsQuestionBaseHeaderTitle',
  requiredAsterisk: 'span[aria-label*="Required"], span[aria-label*="required"], span.v4yVk, .freebirdFormviewerComponentsQuestionBaseRequiredAsterisk',
  dateInput: 'input[type="date"]',
  dateSubInputs: 'input[aria-label*="Month"], input[aria-label*="Day"], input[aria-label*="Year"], input[aria-label*="month"], input[aria-label*="day"], input[aria-label*="year"]',
  radioGroup: 'div[role="radiogroup"]',
  radioOption: 'div[role="radio"], input[type="radio"]',
  checkboxOption: 'div[role="checkbox"], input[type="checkbox"]',
  listbox: 'div[role="listbox"], select',
  listboxOption: 'div[role="option"], option',
  textarea: 'textarea, textarea.KHwjLf',
  textInput: 'input[type="text"], input[type="number"], input.whsOnd, input:not([type="hidden"])',
};

export class GoogleFormsAdapter implements FormAdapter {
  name = 'GoogleFormsAdapter';

  static isGoogleFormsContainer(el: HTMLElement): boolean {
    return !!el.closest(GOOGLE_FORMS_SELECTORS.container);
  }

  canHandle(doc: Document): boolean {
    const isGoogleUrl = typeof window !== 'undefined' && window.location.href.includes('docs.google.com/forms');
    const hasGoogleFormDom = !!doc.querySelector(`${GOOGLE_FORMS_SELECTORS.detectionForm}, ${GOOGLE_FORMS_SELECTORS.container}`);
    return isGoogleUrl || hasGoogleFormDom;
  }

  extractFields(doc: Document): ExtractedField[] {
    const fields: ExtractedField[] = [];
    
    // Find all question containers
    let containers = Array.from(
      doc.querySelectorAll<HTMLElement>(GOOGLE_FORMS_SELECTORS.container)
    );

    // Fallback if containers aren't found directly: search by semantic headings role="heading"
    if (containers.length === 0) {
      const headings = Array.from(doc.querySelectorAll<HTMLElement>('div[role="heading"]'));
      containers = headings
        .map((h) => h.closest<HTMLElement>(GOOGLE_FORMS_SELECTORS.container))
        .filter((el): el is HTMLElement => el !== null);
    }

    containers.forEach((container, index) => {
      const field = this.extractSingleField(container, index);
      if (field) {
        fields.push(field);
      }
    });

    return fields;
  }

  private extractSingleField(container: HTMLElement, index: number): ExtractedField | null {
    // Extract Question Label prioritizing semantic heading or aria-label
    const headingEl = container.querySelector<HTMLElement>(GOOGLE_FORMS_SELECTORS.heading);
    
    let rawLabel = headingEl ? headingEl.textContent || '' : '';
    if (!rawLabel) {
      const ariaLabelEl = container.querySelector<HTMLElement>('[aria-label]');
      if (ariaLabelEl) {
        rawLabel = ariaLabelEl.getAttribute('aria-label') || '';
      }
    }

    if (!rawLabel.trim()) return null;

    // Determine if required via semantic ARIA indicator or asterisk
    const isRequired =
      container.querySelector(GOOGLE_FORMS_SELECTORS.requiredAsterisk) !== null ||
      rawLabel.includes('*');

    // Clean label text
    const label = rawLabel
      .replace(/[\*\u2217]/g, '')
      .replace(/Required field/gi, '')
      .replace(/Required question/gi, '')
      .trim();

    const fieldId = container.getAttribute('data-item-id') || container.getAttribute('jsmodel') || `google_form_field_${index}`;

    // 1. Check Date field
    const dateInput = container.querySelector<HTMLInputElement>(GOOGLE_FORMS_SELECTORS.dateInput);
    const isDateContainer = dateInput || container.querySelectorAll(GOOGLE_FORMS_SELECTORS.dateSubInputs).length > 0;
    if (isDateContainer) {
      return {
        id: fieldId,
        label,
        type: 'date',
        required: isRequired,
        currentValue: dateInput ? dateInput.value : '',
        element: dateInput || container,
        containerElement: container,
      };
    }

    // 2. Check Radios / Multiple Choice
    const radioGroup = container.querySelector(GOOGLE_FORMS_SELECTORS.radioGroup);
    const radioEls = Array.from(container.querySelectorAll<HTMLElement>(GOOGLE_FORMS_SELECTORS.radioOption));
    if (radioGroup || radioEls.length > 0) {
      const options: FieldOption[] = radioEls.map((radio) => {
        const optionLabel =
          radio.getAttribute('aria-label') ||
          radio.getAttribute('data-value') ||
          radio.closest('label')?.textContent ||
          radio.parentElement?.textContent ||
          radio.textContent ||
          '';
        const cleanOptionLabel = optionLabel.replace(/\s+/g, ' ').trim();
        return {
          label: cleanOptionLabel,
          value: cleanOptionLabel,
          element: radio,
        };
      });

      const checkedRadio = radioEls.find((r) => r.getAttribute('aria-checked') === 'true' || (r as HTMLInputElement).checked);
      const currentValue = checkedRadio ? checkedRadio.getAttribute('aria-label') || checkedRadio.textContent || '' : '';

      return {
        id: fieldId,
        label,
        type: 'radio',
        required: isRequired,
        options,
        currentValue: currentValue.trim(),
        element: radioGroup as HTMLElement || container,
        containerElement: container,
      };
    }

    // 3. Check Checkboxes
    const checkboxEls = Array.from(container.querySelectorAll<HTMLElement>(GOOGLE_FORMS_SELECTORS.checkboxOption));
    if (checkboxEls.length > 0) {
      const options: FieldOption[] = checkboxEls.map((cb) => {
        const optionLabel =
          cb.getAttribute('aria-label') ||
          cb.getAttribute('data-value') ||
          cb.closest('label')?.textContent ||
          cb.parentElement?.textContent ||
          cb.textContent ||
          '';
        const cleanOptionLabel = optionLabel.replace(/\s+/g, ' ').trim();
        return {
          label: cleanOptionLabel,
          value: cleanOptionLabel,
          element: cb,
        };
      });

      const checkedValues = checkboxEls
        .filter((cb) => cb.getAttribute('aria-checked') === 'true' || (cb as HTMLInputElement).checked)
        .map((cb) => (cb.getAttribute('aria-label') || cb.textContent || '').trim());

      return {
        id: fieldId,
        label,
        type: 'checkbox',
        required: isRequired,
        options,
        currentValue: checkedValues,
        element: container,
        containerElement: container,
      };
    }

    // 4. Check Dropdown / Listbox
    const listbox = container.querySelector<HTMLElement>(GOOGLE_FORMS_SELECTORS.listbox);
    if (listbox) {
      const optionEls = Array.from(listbox.querySelectorAll<HTMLElement>(GOOGLE_FORMS_SELECTORS.listboxOption));
      const options: FieldOption[] = optionEls.map((opt) => {
        const txt = (opt.textContent || opt.getAttribute('data-value') || '').trim();
        return { label: txt, value: txt, element: opt };
      });

      return {
        id: fieldId,
        label,
        type: 'dropdown',
        required: isRequired,
        options,
        currentValue: (listbox.getAttribute('data-value') || listbox.textContent || '').trim(),
        element: listbox,
        containerElement: container,
      };
    }

    // 5. Check Paragraph (Textarea)
    const textarea = container.querySelector<HTMLTextAreaElement>(GOOGLE_FORMS_SELECTORS.textarea);
    if (textarea) {
      return {
        id: fieldId,
        label,
        type: 'paragraph',
        required: isRequired,
        currentValue: textarea.value,
        element: textarea,
        containerElement: container,
      };
    }

    // 6. Check Standard / Custom Text / Number Input
    const textInput = container.querySelector<HTMLInputElement>(GOOGLE_FORMS_SELECTORS.textInput);
    if (textInput) {
      const isNumber = textInput.type === 'number' || label.toLowerCase().includes('age') || label.toLowerCase().includes('year');
      return {
        id: fieldId,
        label,
        type: isNumber ? 'number' : 'text',
        required: isRequired,
        currentValue: textInput.value,
        element: textInput,
        containerElement: container,
      };
    }

    return null;
  }
}
