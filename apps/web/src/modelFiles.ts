/**
 * The offline model on phones: kept as ordinary files in the app's own folder (Directory.Data).
 *
 * The browser cache (Cache Storage) of the app's web view can be cleared by the system or refuse a 130 MB file
 * when space is short, and then the model was downloaded again and again (after each update, or offline it was
 * "missing"). Files in the app's folder stay through updates until the app is removed.
 * On the web the Cache Storage is still used (checkEngine.ts).
 */
import { Capacitor } from '@capacitor/core';
import { MODEL_ROOT } from './checkEngine';

export const MODEL = 'gector-roberta-base-5k';
const DIR = `models/v1/${MODEL}`;
const DONE = `${DIR}/complete.json`;
/** every file the model and its tokenizer read (the big one last, for the progress) */
const FILES = ['labels.json', 'verb-form-vocab.txt', 'tokenizer.json', 'tokenizer_config.json', 'special_tokens_map.json',
  'added_tokens.json', 'vocab.json', 'merges.txt', 'model.int8.onnx'];
const OPTIONAL = new Set(['special_tokens_map.json', 'added_tokens.json', 'vocab.json', 'merges.txt']);

export const nativeFiles = () => Capacitor.isNativePlatform();
const fs = () => import('@capacitor/filesystem');

/** The folder of the stored model as a URL the web view (and the check worker) can read; undefined = not stored. */
export async function localModelRoot(): Promise<string | undefined> {
  if (!nativeFiles()) return undefined;
  const { Filesystem, Directory } = await fs();
  try { await Filesystem.stat({ path: DONE, directory: Directory.Data }); } catch { return undefined; }
  const { uri } = await Filesystem.getUri({ path: 'models/v1', directory: Directory.Data });
  return Capacitor.convertFileSrc(uri).replace(/\/?$/, '/');
}

function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

let saving: Promise<void> | undefined;
/** Download the model into the app's folder (once). Written in pieces, so memory stays low. */
export function saveModelToDevice(onProgress?: (got: number, total: number) => void): Promise<void> {
  saving ??= (async () => {
    const { Filesystem, Directory } = await fs();
    const big = 128_687_044;
    let before = 0;
    for (const name of FILES) {
      const res = await fetch(`${MODEL_ROOT}${MODEL}/${name}`);
      if (!res.ok || !res.body) {
        if (OPTIONAL.has(name) && res.status === 404) continue;
        throw new Error(`${name}: HTTP ${res.status}`);
      }
      const path = `${DIR}/${name}`;
      const total = name === 'model.int8.onnx' ? Number(res.headers.get('content-length')) || big : 0;
      const reader = res.body.getReader();
      let first = true, got = 0, pending: Uint8Array[] = [], size = 0;
      const flush = async () => {
        if (!size) return;
        const buf = new Uint8Array(size); let o = 0;
        for (const c of pending) { buf.set(c, o); o += c.length; }
        pending = []; size = 0;
        const data = base64(buf);
        if (first) { await Filesystem.writeFile({ path, data, directory: Directory.Data, recursive: true }); first = false; }
        else await Filesystem.appendFile({ path, data, directory: Directory.Data });
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        pending.push(value); size += value.length; got += value.length;
        if (size >= 4 * 1024 * 1024) await flush();
        if (total) onProgress?.(before + got, before + total);
      }
      await flush();
      if (first) await Filesystem.writeFile({ path, data: '', directory: Directory.Data, recursive: true });
    }
    await Filesystem.writeFile({ path: DONE, data: JSON.stringify({ at: new Date().toISOString() }), directory: Directory.Data,
      encoding: (await fs()).Encoding.UTF8, recursive: true });
  })().catch((e) => { saving = undefined; throw e; });
  return saving;
}

export async function removeModelFromDevice(): Promise<void> {
  if (!nativeFiles()) return;
  const { Filesystem, Directory } = await fs();
  saving = undefined;
  await Filesystem.rmdir({ path: DIR, directory: Directory.Data, recursive: true }).catch(() => {});
}
