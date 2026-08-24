import { FormAdapter, ExtractedField } from './types';
import { GoogleFormsAdapter } from './googleFormsAdapter';
import { GenericHtmlAdapter } from './genericHtmlAdapter';

const adapters: FormAdapter[] = [
  new GoogleFormsAdapter(),
  new GenericHtmlAdapter(),
];

export function getFormAdapter(doc: Document = document): FormAdapter {
  for (const adapter of adapters) {
    if (adapter.canHandle(doc)) {
      return adapter;
    }
  }
  return new GenericHtmlAdapter();
}

export function extractFormFields(doc: Document = document): ExtractedField[] {
  const adapter = getFormAdapter(doc);
  return adapter.extractFields(doc);
}
