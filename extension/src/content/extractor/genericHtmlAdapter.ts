import { FormAdapter, ExtractedField, FieldType, FieldOption } from './types';
import { GoogleFormsAdapter } from './googleFormsAdapter';

export class GenericHtmlAdapter implements FormAdapter {
  name = 'GenericHtmlAdapter';

  canHandle(_doc: Document): boolean {
    return true; // Fallback adapter for standard HTML pages
  }

  extractFields(doc: Document): ExtractedField[] {
    const fields: ExtractedField[] = [];
    const inputs = Array.from(
      doc.querySelectorAll<HTMLElement>('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), textarea, select')
    );

    inputs.forEach((inputEl, index) => {
      // Skip if inside a Google Forms question container (handled by GoogleFormsAdapter)
      if (GoogleFormsAdapter.isGoogleFormsContainer(inputEl)) {
        return;
      }

      const label = this.findLabelText(inputEl);
      if (!label) return;

      const isRequired = inputEl.hasAttribute('required') || label.includes('*');
      const cleanLabel = label.replace(/[\*\u2217]/g, '').trim();
      const id = inputEl.id || inputEl.getAttribute('name') || `generic_field_${index}`;

      const tagName = inputEl.tagName.toLowerCase();
      let type: FieldType = 'text';

      if (tagName === 'textarea') {
        type = 'paragraph';
      } else if (tagName === 'select') {
        type = 'dropdown';
      } else if (tagName === 'input') {
        const inputType = (inputEl as HTMLInputElement).type.toLowerCase();
        if (inputType === 'radio') type = 'radio';
        else if (inputType === 'checkbox') type = 'checkbox';
        else if (inputType === 'date') type = 'date';
        else if (inputType === 'number') type = 'number';
      }

      let options: FieldOption[] | undefined;
      if (tagName === 'select') {
        const select = inputEl as HTMLSelectElement;
        options = Array.from(select.options).map((opt) => ({
          label: opt.text.trim(),
          value: opt.value || opt.text.trim(),
          element: opt,
        }));
      }

      fields.push({
        id,
        label: cleanLabel,
        type,
        required: isRequired,
        options,
        currentValue: (inputEl as HTMLInputElement).value || null,
        element: inputEl,
        containerElement: inputEl.parentElement,
      });
    });

    return fields;
  }

  private findLabelText(inputEl: HTMLElement): string {
    // 1. Check associated <label for="...">
    if (inputEl.id) {
      const labelEl = inputEl.ownerDocument.querySelector<HTMLLabelElement>(`label[for="${inputEl.id}"]`);
      if (labelEl && labelEl.textContent) return labelEl.textContent;
    }

    // 2. Check parent <label>
    const parentLabel = inputEl.closest('label');
    if (parentLabel && parentLabel.textContent) return parentLabel.textContent;

    // 3. Check aria-label or placeholder or name
    return (
      inputEl.getAttribute('aria-label') ||
      inputEl.getAttribute('placeholder') ||
      inputEl.getAttribute('name') ||
      ''
    );
  }
}
