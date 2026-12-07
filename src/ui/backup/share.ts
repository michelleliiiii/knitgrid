// Saving a file (backup BKP-01, PNG ED-22): on iPhone, iPad and Android the
// Share sheet lets the user save it to Files or Photos in one step; on a
// computer it is a normal download (owner 2026-12-06: desktop browsers that
// support sharing showed nothing, so the file was never saved).

export type SaveResult = 'shared' | 'downloaded' | 'cancelled' | 'blocked';

/** True on phones and tablets, where the Share sheet is the way to save a file. */
export function prefersShareSheet(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/** A normal browser download. */
export function downloadFile(file: Blob, fileName: string): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * 'blocked' means the browser refused the Share sheet because too much time
 * passed since the tap (iOS needs a fresh tap): ask the user to tap once more.
 */
export async function shareOrDownload(fileName: string, data: Uint8Array | Blob, mimeType: string): Promise<SaveResult> {
  const file = new File([data as Uint8Array<ArrayBuffer> | Blob], fileName, { type: mimeType });
  if (prefersShareSheet() && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      if (e instanceof DOMException && e.name === 'NotAllowedError') return 'blocked';
      // Other failures: fall back to a download.
    }
  }
  downloadFile(file, fileName);
  return 'downloaded';
}
