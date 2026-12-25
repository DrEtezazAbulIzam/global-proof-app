/**
 * Save a file the app made (marked PDF, Word report).
 * Web: a normal download. Android/iOS app: written straight into Documents/Global-Proof, then a message says
 * where it is and offers sharing; if that folder can't be written, the system share sheet opens instead.
 */
export async function shareSaved(uri: string, name: string): Promise<void> {
  const { Share } = await import('@capacitor/share');
  await Share.share({ title: name, files: [uri], dialogTitle: name });
}

export async function saveFile(blob: Blob, name: string): Promise<void> {
  if (!import.meta.env.VITE_NATIVE) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    return;
  }
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const data = await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] ?? '');
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });
  const safe = name.replace(/[^\p{L}\p{N} ._-]/gu, '_');
  // saved at once into Documents/Global-Proof (no extra taps); a short message then offers sharing
  try {
    try { const p = await Filesystem.checkPermissions(); if (p.publicStorage !== 'granted') await Filesystem.requestPermissions(); } catch { /* not needed on newer Android */ }
    const { uri } = await Filesystem.writeFile({ path: `Global-Proof/${safe}`, data, directory: Directory.Documents, recursive: true });
    window.dispatchEvent(new CustomEvent('gp-saved', { detail: { name: safe, uri } }));
    return;
  } catch {
    // the public folder could not be written: the share screen instead (Save to Files / Drive…)
    const { uri } = await Filesystem.writeFile({ path: safe, data, directory: Directory.Cache });
    await Share.share({ title: safe, files: [uri], dialogTitle: safe });
  }
}

/** Print the current page (the report): the browser's print, or Android's print screen ("Save as PDF"). */
export async function printPage(name: string): Promise<void> {
  if (!import.meta.env.VITE_NATIVE) { window.print(); return; }
  const { registerPlugin } = await import('@capacitor/core');
  const Printer = registerPlugin<{ print(o: { name: string }): Promise<void> }>('Printer');
  await Printer.print({ name });
}
