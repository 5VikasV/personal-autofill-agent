import { extractFormFields } from './extractor/formAdapter';
import { FormFiller } from './filler/formFiller';

const filler = new FormFiller();

console.log('[Personal Autofill Agent] Content script loaded.');

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (request.type === 'EXTRACT_FORM') {
      try {
          const fields = extractFormFields(document);
          const serializableFields = fields.map(({ element, containerElement, options, ...rest }) => ({
            ...rest,
            options: options?.map(({ element: _el, ...optRest }) => optRest),
          }));
          sendResponse({
            success: true,
            fieldsCount: fields.length,
            fields: serializableFields,
          });
      } catch (err) {
        sendResponse({
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return true;
    }

    if (request.type === 'FILL_FORM') {
      try {
        const fields = extractFormFields(document);
        const approvedMatches = request.approvedMatches || [];
        const report = filler.fillForm(fields, approvedMatches);

        sendResponse({
          success: true,
          report,
        });
      } catch (err) {
        sendResponse({
          success: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      return true;
    }
  });
}
