import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { type ExportDocument, exportFileName } from './account.schema';

export type ShareOutcome = 'shared' | 'unavailable';

/**
 * Writes the export to the app's PRIVATE cache (not a public folder, not the gallery), opens the
 * system share sheet so the person chooses where it goes, then deletes the cache copy.
 * The content is never logged.
 */
export async function shareExport(document: ExportDocument): Promise<ShareOutcome> {
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';

  const file = new File(Paths.cache, exportFileName(document.exportedAt));
  try {
    if (file.exists) file.delete();
    file.create();
    await file.write(JSON.stringify(document, null, 2));
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Save a copy of your data',
      UTI: 'public.json',
    });
    return 'shared';
  } finally {
    try {
      if (file.exists) file.delete();
    } catch {
      // The cache is cleaned by the system anyway.
    }
  }
}
