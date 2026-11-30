import "server-only";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

const ALLOWED: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };
/** Uploads live outside /public (Next.js only serves public files that existed at build time) */
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "storage", "uploads"));

/** Stores an uploaded image on the server's disk and returns its URL (served by app/uploads/[...path]). */
export async function saveImage(file: File, folder: string, maxBytes = 2_000_000) {
  const ext = ALLOWED[file.type];
  if (!ext) throw new Error("Only PNG, JPG, WEBP or SVG images are allowed.");
  if (file.size > maxBytes) throw new Error(`Image must be smaller than ${Math.round(maxBytes / 1e6)} MB.`);
  const name = `${folder}/${randomUUID()}.${ext}`;
  await mkdir(path.join(UPLOAD_DIR, folder), { recursive: true });
  await writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${name}`;
}
