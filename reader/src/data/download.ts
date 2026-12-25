/** Apart from `backupFiles.ts`, so a content script can save a file without the database code. */

/** Hands a text to the browser's download. */
export function downloadText(name: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The download reads the blob after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
