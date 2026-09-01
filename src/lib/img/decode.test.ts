import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNREADABLE } from "./decoders";

const decodeWith = vi.hoisted(() => vi.fn());

vi.mock("./decoders", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./decoders")>()),
  decodeWith,
}));

const { decodeImage } = await import("./decode");

function fixture(name: string) {
  return new Blob([
    new Uint8Array(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)))),
  ]);
}

const NATIVE = { native: true } as unknown as ImageBitmap;
const FALLBACK = { native: false } as unknown as ImageBitmap;

const createImageBitmap = vi.fn();

beforeEach(() => {
  decodeWith.mockReset().mockResolvedValue(FALLBACK);
  createImageBitmap.mockReset();
  vi.stubGlobal("createImageBitmap", createImageBitmap);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("decodeImage", () => {
  it("lets the browser do it, and does not look at the file at all", async () => {
    createImageBitmap.mockResolvedValue(NATIVE);
    const options = { imageOrientation: "from-image" } as const;

    await expect(decodeImage(fixture("sample.heic"), options)).resolves.toBe(NATIVE);
    expect(createImageBitmap).toHaveBeenCalledWith(expect.any(Blob), options);
    expect(decodeWith).not.toHaveBeenCalled();
  });

  it("falls back to libheif only once the browser has refused", async () => {
    createImageBitmap.mockRejectedValue(new Error("nope"));
    const blob = fixture("sample.heic");

    await expect(decodeImage(blob)).resolves.toBe(FALLBACK);
    expect(decodeWith).toHaveBeenCalledWith("heif", blob);
  });

  it("falls back to the TIFF decoder for a TIFF", async () => {
    createImageBitmap.mockRejectedValue(new Error("nope"));
    const blob = fixture("sample.tif");

    await expect(decodeImage(blob)).resolves.toBe(FALLBACK);
    expect(decodeWith).toHaveBeenCalledWith("tiff", blob);
  });

  it("does not start a decoder for a file no decoder could read", async () => {
    createImageBitmap.mockRejectedValue(new Error("nope"));
    const broken = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46])]);

    await expect(decodeImage(broken)).rejects.toThrow(UNREADABLE);
    expect(decodeWith).not.toHaveBeenCalled();
  });
});
