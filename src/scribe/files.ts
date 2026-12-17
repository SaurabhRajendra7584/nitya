import {NativeModules} from 'react-native';

export type PickedFile = {
  name: string;
  mime: string;
  base64?: string;
  path?: string;
};

type ScribeFilesNative = {
  saveFile(filename: string, mimeType: string, base64: string): Promise<boolean | null>;
  pickFile(): Promise<PickedFile | null>;
  renderPdf(path: string, maxPages: number): Promise<{pages: string[]; total: number}>;
  printHtml(title: string, html: string): Promise<boolean | null>;
};

const native = NativeModules.ScribeFiles as ScribeFilesNative | undefined;

function mod(): ScribeFilesNative {
  if (!native) {
    throw new Error('File support is not available in this build');
  }
  return native;
}

export const saveFile = (filename: string, mime: string, base64: string) =>
  mod().saveFile(filename, mime, base64);
export const pickFile = () => mod().pickFile();
export const renderPdf = (path: string, maxPages: number) => mod().renderPdf(path, maxPages);
export const printHtml = (title: string, html: string) => mod().printHtml(title, html);

export const MIME = {
  txt: 'text/plain',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
} as const;

export function safeFilename(raw: string): string {
  const cleaned = raw.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (cleaned || 'Scribe').slice(0, 60);
}

export function extensionOf(name: string): string {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).toLowerCase();
}
