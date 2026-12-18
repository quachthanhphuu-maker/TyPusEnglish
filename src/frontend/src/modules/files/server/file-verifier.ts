import 'server-only';

import crypto from 'node:crypto';
import path from 'node:path';
import {
  FILE_UPLOAD_LIMITS,
  TUTOR_MATERIAL_ALLOWED_MIME_TYPES,
} from '../contracts/file-contract';
import { FileStorageDomainError } from '../contracts/file-errors';

export interface VerifyFileInput {
  buffer: Buffer | Uint8Array;
  declaredMimeType?: string | null;
  fileName?: string | null;
  maxBytes?: number;
  allowedMimeTypes?: readonly string[];
}

export interface VerifiedFileResult {
  detectedMimeType: string;
  sizeBytes: number;
  checksumSha256: string;
  sanitizedFileName: string;
}

const EXTENSION_MIME_FALLBACK: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'audio/mp4',
  '.m4a': 'audio/x-m4a',
  '.webm': 'audio/webm',
  '.ogg': 'audio/ogg',
};

function startsWithBytes(buf: Buffer, expected: readonly number[], offset = 0): boolean {
  if (buf.length < offset + expected.length) return false;
  for (let i = 0; i < expected.length; i += 1) {
    if (buf[offset + i] !== expected[i]) return false;
  }
  return true;
}

function matchesMagicSignature(mimeType: string, buf: Buffer): boolean {
  if (buf.length === 0) return false;

  switch (mimeType) {
    case 'application/pdf':
      // %PDF-
      return startsWithBytes(buf, [0x25, 0x50, 0x44, 0x46, 0x2d]);

    case 'image/png':
      // 89 50 4E 47 0D 0A 1A 0A
      return startsWithBytes(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    case 'image/jpeg':
      // FF D8 FF
      return startsWithBytes(buf, [0xff, 0xd8, 0xff]);

    case 'image/gif':
      // GIF87a or GIF89a
      return (
        startsWithBytes(buf, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
        startsWithBytes(buf, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
      );

    case 'image/webp':
      // RIFF....WEBP
      return (
        startsWithBytes(buf, [0x52, 0x49, 0x46, 0x46], 0) &&
        startsWithBytes(buf, [0x57, 0x45, 0x42, 0x50], 8)
      );

    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
      // ZIP local file header 50 4B 03 04
      return startsWithBytes(buf, [0x50, 0x4b, 0x03, 0x04]);

    case 'application/msword':
    case 'application/vnd.ms-powerpoint':
    case 'application/vnd.ms-excel':
      // OLE2 Compound File D0 CF 11 E0
      return startsWithBytes(buf, [0xd0, 0xcf, 0x11, 0xe0]);

    case 'audio/mpeg':
      // ID3 tag or MPEG audio frame sync (FF E0 mask)
      return (
        startsWithBytes(buf, [0x49, 0x44, 0x33]) ||
        (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
      );

    case 'audio/wav':
      // RIFF....WAVE
      return (
        startsWithBytes(buf, [0x52, 0x49, 0x46, 0x46], 0) &&
        startsWithBytes(buf, [0x57, 0x41, 0x56, 0x45], 8)
      );

    case 'audio/ogg':
      // OggS
      return startsWithBytes(buf, [0x4f, 0x67, 0x67, 0x53]);

    case 'audio/webm':
      // EBML 1A 45 DF A3
      return startsWithBytes(buf, [0x1a, 0x45, 0xdf, 0xa3]);

    case 'audio/mp4':
    case 'audio/x-m4a':
      // ISO BMFF ftyp box at offset 4
      return startsWithBytes(buf, [0x66, 0x74, 0x79, 0x70], 4);

    default:
      return false;
  }
}

export function sanitizeUploadFileName(rawFileName?: string | null): string {
  if (!rawFileName || typeof rawFileName !== 'string') {
    return 'attachment';
  }
  const base = path.posix
    .basename(rawFileName.replace(/\\/g, '/'))
    .replace(/[\u0000-\u001f\u007f"\\;]/g, '_')
    .trim();
  if (!base || base === '.' || base === '..') {
    return 'attachment';
  }
  return base.slice(0, 200);
}

const MIME_ALIASES: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'audio/mp3': 'audio/mpeg',
  'audio/m4a': 'audio/x-m4a',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
};

export function verifyUploadedFile(input: VerifyFileInput): VerifiedFileResult {
  const buf = Buffer.isBuffer(input.buffer) ? input.buffer : Buffer.from(input.buffer);
  const maxBytes = input.maxBytes ?? FILE_UPLOAD_LIMITS.TUTOR_MATERIAL_MAX_BYTES;
  const allowedMimeTypes = input.allowedMimeTypes ?? TUTOR_MATERIAL_ALLOWED_MIME_TYPES;

  if (buf.byteLength > maxBytes) {
    throw new FileStorageDomainError('FILE_TOO_LARGE');
  }

  const sanitizedFileName = sanitizeUploadFileName(input.fileName);
  const rawDeclared = (input.declaredMimeType ?? '').split(';')[0]?.trim().toLowerCase() || '';

  let effectiveMime = MIME_ALIASES[rawDeclared] ?? rawDeclared;
  if (!effectiveMime || effectiveMime === 'application/octet-stream') {
    const ext = path.posix.extname(sanitizedFileName).toLowerCase();
    effectiveMime = EXTENSION_MIME_FALLBACK[ext] ?? effectiveMime;
  }

  if (!effectiveMime || !allowedMimeTypes.includes(effectiveMime)) {
    throw new FileStorageDomainError('UNSUPPORTED_FILE_TYPE');
  }

  if (buf.byteLength === 0 || !matchesMagicSignature(effectiveMime, buf)) {
    throw new FileStorageDomainError('FILE_SIGNATURE_MISMATCH');
  }

  const checksumSha256 = crypto.createHash('sha256').update(buf).digest('hex');

  return {
    detectedMimeType: effectiveMime,
    sizeBytes: buf.byteLength,
    checksumSha256,
    sanitizedFileName,
  };
}
