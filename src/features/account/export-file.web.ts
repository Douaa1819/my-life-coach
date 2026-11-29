import { type ExportDocument, exportFileName } from './account.schema';

export type ShareOutcome = 'shared' | 'unavailable';

/**
 * On the web the file is built in memory and handed to the browser as a download. It is never
 * uploaded or stored; the temporary object URL is revoked straight away.
 */
export async function shareExport(document: ExportDocument): Promise<ShareOutcome> {
  if (typeof window === 'undefined' || typeof Blob === 'undefined') return 'unavailable';
  const blob = new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  try {
    const link = window.document.createElement('a');
    link.href = url;
    link.download = exportFileName(document.exportedAt);
    window.document.body.appendChild(link);
    link.click();
    link.remove();
    return 'shared';
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
