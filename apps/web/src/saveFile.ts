/**
 * Save a file the app made (marked PDF, Word report).
 * Web: a normal download. Android/iOS app: links cannot download inside the app, so the file is written
 * to the app's folder and the system share sheet opens (Save to Files / Drive, WhatsApp, email…).
 */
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
  const { uri } = await Filesystem.writeFile({ path: safe, data, directory: Directory.Cache });
  await Share.share({ title: safe, files: [uri], dialogTitle: safe });
}

/** Print the current page (the report): the browser's print, or Android's print screen ("Save as PDF"). */
export async function printPage(name: string): Promise<void> {
  if (!import.meta.env.VITE_NATIVE) { window.print(); return; }
  const { registerPlugin } = await import('@capacitor/core');
  const Printer = registerPlugin<{ print(o: { name: string }): Promise<void> }>('Printer');
  await Printer.print({ name });
}
