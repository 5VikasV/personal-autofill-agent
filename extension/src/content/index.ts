import { extractFormFields } from './extractor/formAdapter';
import { PipelineMatcher } from '../matcher/pipelineMatcher';
import { FormFiller } from './filler/formFiller';
import { ProfileStore } from '../profile/profileStore';

const profileStore = new ProfileStore();
const filler = new FormFiller();
const pipelineMatcher = new PipelineMatcher();

console.log('[Personal Autofill Agent] Content script loaded.');

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (request.type === 'SCAN_FORM') {
      (async () => {
        try {
          const profile = request.profile || (await profileStore.getProfile());
          const fields = extractFormFields(document);
          // Convert HTMLElement references to serializable field representation for popup messaging
          const serializableFields = fields.map(({ element, containerElement, options, ...rest }) => ({
            ...rest,
            options: options?.map(({ element: _el, ...optRest }) => optRest),
          }));
          const matches = await pipelineMatcher.matchFieldsInPipeline(fields, profile);

          sendResponse({
            success: true,
            fieldsCount: fields.length,
            fields: serializableFields,
            matches,
          });
        } catch (err) {
          sendResponse({
            success: false,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      })();
      return true; // Keep message channel open for async response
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
