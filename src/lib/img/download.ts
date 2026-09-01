import { zip } from "fflate";
import type { ExportedFile } from "./export";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** One file saves as itself; several are packed, so a single click gets them all. */
export async function deliver(files: ExportedFile[], zipStem: string) {
  if (files.length === 1) {
    saveBlob(files[0].blob, files[0].name);
    return;
  }
  saveBlob(await pack(files), `${zipStem}.zip`);
}

export async function pack(files: ExportedFile[]): Promise<Blob> {
  const payload: Record<string, Uint8Array> = {};
  for (const file of files) {
    payload[file.name] = new Uint8Array(await file.blob.arrayBuffer());
  }

  return new Promise<Blob>((resolve, reject) => {
    // Image formats are already compressed; store-only keeps this near-instant
    // and the zip within a few bytes of the size deflating it would give.
    zip(payload, { level: 0 }, (error, data) => {
      if (error) return reject(error);
      resolve(new Blob([data as unknown as BlobPart], { type: "application/zip" }));
    });
  });
}
