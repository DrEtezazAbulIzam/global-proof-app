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
  const data = await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1] ?? '');
    r.onerror = () => fail(r.error);
    r.readAsDataURL(blob);
  });
  await saveBase64(data, name);
}

/** App: a file (base64) written straight into Documents/Global-Proof, then a message offers sharing it. */
async function saveBase64(data: string, name: string): Promise<void> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const safe = name.replace(/[^\p{L}\p{N} ._()-]/gu, '_');
  try {
    try { const p = await Filesystem.checkPermissions(); if (p.publicStorage !== 'granted') await Filesystem.requestPermissions(); } catch { /* not needed on newer Android */ }
    const { uri } = await Filesystem.writeFile({ path: `Global-Proof/${safe}`, data, directory: Directory.Documents, recursive: true });
    window.dispatchEvent(new CustomEvent('gp-saved', { detail: { name: safe, uri } }));
  } catch {
    // the public folder could not be written: the share screen instead (Save to Files / Drive…)
    const { uri } = await Filesystem.writeFile({ path: safe, data, directory: Directory.Cache });
    await Share.share({ title: safe, files: [uri], dialogTitle: safe });
  }
}

/**
 * Save the current page (the report) as PDF. Web: the browser's print. App: the page is written straight into
 * a PDF file in Documents/Global-Proof (no print screen); if that fails, Android's print screen opens.
 */
export async function printPage(name: string): Promise<void> {
  if (!import.meta.env.VITE_NATIVE) { window.print(); return; }
  const { registerPlugin } = await import('@capacitor/core');
  const Printer = registerPlugin<{ print(o: { name: string }): Promise<void>; savePdf(o: { name: string }): Promise<{ path: string }> }>('Printer');
  try {
    const { path } = await Printer.savePdf({ name });
    const { Filesystem } = await import('@capacitor/filesystem');
    const { data } = await Filesystem.readFile({ path });
    await saveBase64(typeof data === 'string' ? data : await blobBase64(data), `${name}.pdf`);
  } catch {
    await Printer.print({ name });
  }
}

const blobBase64 = (b: Blob) => new Promise<string>((ok, fail) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] ?? '');
  r.onerror = () => fail(r.error);
  r.readAsDataURL(b);
});
