import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { getSettings } from "./settings";

const ROOT = path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_DIR ?? "./storage");
/** "db" keeps file bytes in PostgreSQL, for hosts without a persistent disk (e.g. Vercel). Default: "disk". */
const inDb = () => process.env.STORAGE_DRIVER === "db";

// Magic-number sniffing so a renamed executable cannot pass as a PDF/image (report §20.1 file safety).
function sniff(buf: Buffer): string | null {
  if (buf.subarray(0, 4).toString() === "%PDF") return "application/pdf";
  if (buf[0] === 0x89 && buf.subarray(1, 4).toString() === "PNG") return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (buf[0] === 0x50 && buf[1] === 0x4b) return "zip"; // docx/xlsx containers
  return null;
}

export class UploadError extends Error {}

/** Validates type/size/signature, stores the file outside the web root and records a SHA-256 fingerprint. */
export async function storeUpload(file: File, uploadedById?: string) {
  const s = await getSettings();
  if (!file || file.size === 0) throw new UploadError("EMPTY");
  if (file.size > s.attachments.maxMb * 1024 * 1024) throw new UploadError("TOO_LARGE");
  if (!s.attachments.mimes.includes(file.type)) throw new UploadError("TYPE");
  const buf = Buffer.from(await file.arrayBuffer());
  const sniffed = sniff(buf);
  const officeType = file.type.includes("openxmlformats");
  if (!sniffed || (sniffed === "zip" ? !officeType : sniffed !== file.type)) throw new UploadError("SIGNATURE");
  const key = `${new Date().toISOString().slice(0, 7)}/${randomToken(18)}`;
  if (!inDb()) {
    await mkdir(path.join(ROOT, path.dirname(key)), { recursive: true });
    await writeFile(path.join(ROOT, key), buf);
  }
  return db.storedFile.create({
    select: { id: true, storageKey: true, originalName: true, mime: true, size: true, sha256: true, scanStatus: true, uploadedById: true, createdAt: true },
    data: { ...(inDb() ? { data: buf } : {}), storageKey: key, originalName: file.name.slice(0, 200), mime: file.type, size: file.size, sha256: sha256(buf), uploadedById, scanStatus: "TYPE_CHECKED" },
  });
}

export async function readStored(storageKey: string) {
  const row = await db.storedFile.findUnique({ where: { storageKey }, select: { data: true } });
  if (row?.data) return Buffer.from(row.data);
  const p = path.join(/* turbopackIgnore: true */ ROOT, storageKey);
  if (!p.startsWith(ROOT)) throw new Error("bad key");
  return readFile(p);
}

export const uploadErrorText = (e: unknown, ar: boolean) => {
  const code = e instanceof UploadError ? e.message : "UNKNOWN";
  const map: Record<string, [string, string]> = {
    EMPTY: ["الملف فارغ.", "The file is empty."],
    TOO_LARGE: ["حجم الملف يتجاوز الحد المسموح.", "The file exceeds the size limit."],
    TYPE: ["نوع الملف غير مسموح. المسموح: PDF وصور وملفات Word/Excel.", "File type not allowed. Allowed: PDF, images, Word/Excel."],
    SIGNATURE: ["محتوى الملف لا يطابق نوعه، ورفض لأسباب أمنية.", "The file content does not match its type and was rejected for safety."],
    UNKNOWN: ["تعذر رفع الملف.", "The file could not be uploaded."],
  };
  return map[code][ar ? 0 : 1];
};
