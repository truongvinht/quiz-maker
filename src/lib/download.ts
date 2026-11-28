/**
 * Trigger a browser download of a text file.
 */
export function downloadTextFile(fileName: string, text: string, mimeType = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke after a delay: revoking immediately can abort the download in Safari.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
