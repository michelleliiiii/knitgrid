// Saving a backup file (BKP-01): on iPhone the Share sheet lets the user save
// the zip to Files or iCloud Drive in one step; elsewhere a normal download.

export type SaveResult = 'shared' | 'downloaded' | 'cancelled' | 'blocked';

/**
 * 'blocked' means the browser refused the Share sheet because too much time
 * passed since the tap (iOS needs a fresh tap): ask the user to tap once more.
 */
export async function shareOrDownload(fileName: string, bytes: Uint8Array, mimeType: string): Promise<SaveResult> {
  const file = new File([bytes as Uint8Array<ArrayBuffer>], fileName, { type: mimeType });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      if (e instanceof DOMException && e.name === 'NotAllowedError') return 'blocked';
      // Other failures: fall back to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'downloaded';
}
