import { ExtractedField } from '../extractor/types';
import { FieldMatchResult } from '../../matcher/types';

export interface FillReport {
  filledCount: number;
  skippedCount: number;
  details: Array<{
    fieldId: string;
    label: string;
    status: 'filled' | 'skipped_no_value' | 'skipped_unmatched' | 'skipped_existing' | 'error';
    message?: string;
  }>;
}

export class FormFiller {
  fillForm(
    extractedFields: ExtractedField[],
    matches: FieldMatchResult[]
  ): FillReport {
    const report: FillReport = {
      filledCount: 0,
      skippedCount: 0,
      details: [],
    };

    const matchMap = new Map<string, FieldMatchResult>();
    matches.forEach((m) => matchMap.set(m.fieldId, m));

    for (const field of extractedFields) {
      const match = matchMap.get(field.id);

      // Rule: Unknown fields must remain untouched
      if (!match || !match.profileKey) {
        report.skippedCount++;
        report.details.push({
          fieldId: field.id,
          label: field.label,
          status: 'skipped_unmatched',
          message: 'No matching profile key',
        });
        continue;
      }

      // Rule: Missing profile values must remain untouched (never invent data)
      if (match.value === null || match.value === undefined || match.value === '') {
        report.skippedCount++;
        report.details.push({
          fieldId: field.id,
          label: field.label,
          status: 'skipped_no_value',
          message: 'Profile value is empty or missing',
        });
        continue;
      }

      // Do not overwrite a value the user or website already supplied.
      if (Array.isArray(field.currentValue) ? field.currentValue.length > 0 : Boolean(field.currentValue)) {
        report.skippedCount++;
        report.details.push({ fieldId: field.id, label: field.label, status: 'skipped_existing', message: 'Field already has a value' });
        continue;
      }

      try {
        const success = this.fillElement(field, match.value);
        if (success) {
          report.filledCount++;
          report.details.push({
            fieldId: field.id,
            label: field.label,
            status: 'filled',
          });
        } else {
          report.skippedCount++;
          report.details.push({
            fieldId: field.id,
            label: field.label,
            status: 'error',
            message: 'Failed to fill field element',
          });
        }
      } catch (err) {
        report.skippedCount++;
        report.details.push({
          fieldId: field.id,
          label: field.label,
          status: 'error',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return report;
  }

  private fillElement(field: ExtractedField, value: string | number | boolean): boolean {
    const el = field.element;
    const strValue = String(value);

    // 1. Text / Paragraph / Number / Date Input
    if (field.type === 'text' || field.type === 'paragraph' || field.type === 'number' || field.type === 'date') {
      const inputEl = el as HTMLInputElement | HTMLTextAreaElement;
      if ('value' in inputEl) {
        inputEl.value = strValue;
        this.dispatchEvents(inputEl);
        return true;
      }
    }

    // 2. Radio / Multiple Choice
    if (field.type === 'radio' && field.options) {
      const targetOption = field.options.find(
        (opt) => opt.label.toLowerCase() === strValue.toLowerCase() || opt.value.toLowerCase() === strValue.toLowerCase()
      );
      if (targetOption && targetOption.element) {
        targetOption.element.click();
        return true;
      }
    }

    // 3. Checkbox
    if (field.type === 'checkbox' && field.options) {
      const targetValues = Array.isArray(value) ? value.map(String) : [strValue];
      let filled = false;
      targetValues.forEach((val) => {
        const targetOpt = field.options?.find(
          (opt) => opt.label.toLowerCase() === val.toLowerCase() || opt.value.toLowerCase() === val.toLowerCase()
        );
        if (targetOpt && targetOpt.element) {
          const isChecked = targetOpt.element.getAttribute('aria-checked') === 'true' || (targetOpt.element as HTMLInputElement).checked;
          if (!isChecked) {
            targetOpt.element.click();
          }
          filled = true;
        }
      });
      return filled;
    }

    // 4. Dropdown / Select
    if (field.type === 'dropdown') {
      if (el.tagName.toLowerCase() === 'select') {
        const select = el as HTMLSelectElement;
        select.value = strValue;
        this.dispatchEvents(select);
        return true;
      } else if (field.options) {
        const targetOpt = field.options.find(
          (opt) => opt.label.toLowerCase() === strValue.toLowerCase() || opt.value.toLowerCase() === strValue.toLowerCase()
        );
        if (targetOpt && targetOpt.element) {
          targetOpt.element.click();
          return true;
        }
      }
    }

    return false;
  }

  private dispatchEvents(el: HTMLElement) {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }
}
