export type FieldType =
  | 'text'
  | 'paragraph'
  | 'dropdown'
  | 'radio'
  | 'checkbox'
  | 'date'
  | 'number';

export interface FieldOption {
  label: string;
  value: string;
  element?: HTMLElement | null;
}

export interface ExtractedField {
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  options?: FieldOption[];
  currentValue?: string | string[] | null;
  element: HTMLElement;
  containerElement?: HTMLElement | null;
}

export interface FormAdapter {
  name: string;
  canHandle(document: Document): boolean;
  extractFields(document: Document): ExtractedField[];
}
