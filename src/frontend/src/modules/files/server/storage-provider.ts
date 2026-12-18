import 'server-only';

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  IPrivateStorageProvider,
  StorageObjectMetadata,
  StoragePutInput,
} from '../contracts/file-contract';
import { FileStorageDomainError } from '../contracts/file-errors';

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9._-]+$/;
const EMPTY_PAYLOAD_SHA256 =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

export function sanitizeObjectKey(rawKey: string): string {
  if (typeof rawKey !== 'string') {
    throw new FileStorageDomainError('VALIDATION_ERROR', { objectKey: 'INVALID_OBJECT_KEY' });
  }

  const normalized = rawKey.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!normalized || normalized.length > 512 || normalized.includes('\0')) {
    throw new FileStorageDomainError('VALIDATION_ERROR', { objectKey: 'INVALID_OBJECT_KEY' });
  }

  const segments = normalized.split('/');
  for (const segment of segments) {
    if (
      !segment ||
      segment === '.' ||
      segment === '..' ||
      !SAFE_SEGMENT_RE.test(segment)
    ) {
      throw new FileStorageDomainError('FORBIDDEN', { objectKey: 'PATH_TRAVERSAL_REJECTED' });
    }
  }

  return segments.join('/');
}

export function buildPrivateObjectKey(
  namespace: 'materials' | 'assignments' | 'submissions',
  ownerUserId: string,
  fileName: string,
): string {
  const safeOwner = ownerUserId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'user';
  const baseName = path.posix
    .basename(fileName.replace(/\\/g, '/'))
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 120) || 'file';
  const uniqueId = crypto.randomUUID().replace(/-/g, '');
  return sanitizeObjectKey(`${namespace}/${safeOwner}/${Date.now()}_${uniqueId}_${baseName}`);
}

export class LocalPrivateStorageProvider implements IPrivateStorageProvider {
  readonly driverName = 'local-private' as const;
  private readonly rootDir: string;

  constructor(customRootDir?: string) {
    const configured =
      customRootDir ??
      process.env.PRIVATE_STORAGE_DIR ??
      path.resolve(process.cwd(), 'private-storage');
    const resolvedRoot = path.resolve(configured);
    const publicDir = path.resolve(process.cwd(), 'public');
    const publicWithSep = publicDir.endsWith(path.sep) ? publicDir : `${publicDir}${path.sep}`;

    if (resolvedRoot === publicDir || resolvedRoot.startsWith(publicWithSep)) {
      throw new Error('PRIVATE_STORAGE_DIR must not point inside public/');
    }

    this.rootDir = resolvedRoot;
  }

  private resolveSafePath(objectKey: string): { safeKey: string; fullPath: string } {
    const safeKey = sanitizeObjectKey(objectKey);
    const fullPath = path.resolve(this.rootDir, ...safeKey.split('/'));
    const rootWithSep = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : `${this.rootDir}${path.sep}`;

    if (!fullPath.startsWith(rootWithSep)) {
      throw new FileStorageDomainError('FORBIDDEN', { objectKey: 'PATH_TRAVERSAL_REJECTED' });
    }

    return { safeKey, fullPath };
  }

  async putObject(input: StoragePutInput): Promise<StorageObjectMetadata> {
    const { safeKey, fullPath } = this.resolveSafePath(input.objectKey);
    const buffer = Buffer.isBuffer(input.body) ? input.body : Buffer.from(input.body);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, buffer);
    return {
      objectKey: safeKey,
      sizeBytes: buffer.byteLength,
    };
  }

  async readObject(objectKey: string): Promise<Buffer> {
    const { fullPath } = this.resolveSafePath(objectKey);
    try {
      return await fs.readFile(fullPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
        throw new FileStorageDomainError('ATTACHMENT_NOT_FOUND');
      }
      throw error;
    }
  }

  async deleteObject(objectKey: string): Promise<void> {
    const { fullPath } = this.resolveSafePath(objectKey);
    try {
      await fs.unlink(fullPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return;
      }
      throw error;
    }
  }
}

export interface S3StorageConfig {
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  endpoint?: string;
  sessionToken?: string;
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

export class S3PrivateStorageProvider implements IPrivateStorageProvider {
  readonly driverName = 's3-private' as const;
  private readonly config: S3StorageConfig;

  constructor(config: S3StorageConfig) {
    this.config = config;
  }

  private buildObjectUrl(safeKey: string): URL {
    const encodedKey = safeKey.split('/').map(encodeRfc3986).join('/');
    const encodedBucket = encodeRfc3986(this.config.bucket);

    if (this.config.endpoint) {
      const base = new URL(this.config.endpoint);
      const prefix = base.pathname.replace(/\/+$/g, '');
      base.pathname = `${prefix}/${encodedBucket}/${encodedKey}`;
      base.search = '';
      return base;
    }

    return new URL(
      `https://${encodedBucket}.s3.${this.config.region}.amazonaws.com/${encodedKey}`,
    );
  }

  private signRequest(
    method: 'PUT' | 'GET' | 'DELETE',
    url: URL,
    payloadHash: string,
    extraHeaders: Record<string, string> = {},
  ): Record<string, string> {
    const { amzDate, dateStamp } = formatAmzDate(new Date());
    const headers: Record<string, string> = {
      host: url.host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      ...extraHeaders,
    };

    if (this.config.sessionToken) {
      headers['x-amz-security-token'] = this.config.sessionToken;
    }

    const sortedHeaderEntries = Object.entries(headers)
      .map(([k, v]) => [k.toLowerCase(), v.trim().replace(/\s+/g, ' ')] as const)
      .sort(([a], [b]) => a.localeCompare(b));

    const canonicalHeaders = sortedHeaderEntries
      .map(([k, v]) => `${k}:${v}\n`)
      .join('');
    const signedHeaders = sortedHeaderEntries.map(([k]) => k).join(';');

    const canonicalRequest = [
      method,
      url.pathname,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const credentialScope = `${dateStamp}/${this.config.region}/s3/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = hmacSha256(`AWS4${this.config.secretAccessKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, this.config.region);
    const kService = hmacSha256(kRegion, 's3');
    const kSigning = hmacSha256(kService, 'aws4_request');
    const signature = crypto
      .createHmac('sha256', kSigning)
      .update(stringToSign, 'utf8')
      .digest('hex');

    const requestHeaders: Record<string, string> = {};
    for (const [k, v] of sortedHeaderEntries) {
      if (k !== 'host') {
        requestHeaders[k] = v;
      }
    }
    requestHeaders.Authorization =
      `AWS4-HMAC-SHA256 Credential=${this.config.accessKeyId}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`;

    return requestHeaders;
  }

  async putObject(input: StoragePutInput): Promise<StorageObjectMetadata> {
    const safeKey = sanitizeObjectKey(input.objectKey);
    const buffer = Buffer.isBuffer(input.body) ? input.body : Buffer.from(input.body);
    const url = this.buildObjectUrl(safeKey);
    const payloadHash = sha256Hex(buffer);
    const headers = this.signRequest('PUT', url, payloadHash, {
      'content-type': input.contentType || 'application/octet-stream',
    });

    const response = await fetch(url.toString(), {
      method: 'PUT',
      headers,
      body: new Uint8Array(buffer),
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new FileStorageDomainError('INTERNAL_ERROR');
    }

    return {
      objectKey: safeKey,
      sizeBytes: buffer.byteLength,
    };
  }

  async readObject(objectKey: string): Promise<Buffer> {
    const safeKey = sanitizeObjectKey(objectKey);
    const url = this.buildObjectUrl(safeKey);
    const headers = this.signRequest('GET', url, EMPTY_PAYLOAD_SHA256);

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers,
      cache: 'no-store',
    });

    if (response.status === 404) {
      throw new FileStorageDomainError('ATTACHMENT_NOT_FOUND');
    }
    if (!response.ok) {
      throw new FileStorageDomainError('INTERNAL_ERROR');
    }

    return Buffer.from(await response.arrayBuffer());
  }

  async deleteObject(objectKey: string): Promise<void> {
    const safeKey = sanitizeObjectKey(objectKey);
    const url = this.buildObjectUrl(safeKey);
    const headers = this.signRequest('DELETE', url, EMPTY_PAYLOAD_SHA256);

    const response = await fetch(url.toString(), {
      method: 'DELETE',
      headers,
      cache: 'no-store',
    });

    if (response.status === 404 || response.status === 204 || response.ok) {
      return;
    }

    throw new FileStorageDomainError('INTERNAL_ERROR');
  }
}

export function getPrivateStorageProvider(): IPrivateStorageProvider {
  const bucket = process.env.S3_BUCKET?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
  const region = process.env.S3_REGION?.trim();
  const endpoint = process.env.S3_ENDPOINT?.trim();

  if (bucket && accessKeyId && secretAccessKey && (region || endpoint)) {
    return new S3PrivateStorageProvider({
      bucket,
      accessKeyId,
      secretAccessKey,
      region: region || 'auto',
      endpoint: endpoint || undefined,
      sessionToken: process.env.S3_SESSION_TOKEN?.trim() || undefined,
    });
  }

  return new LocalPrivateStorageProvider();
}
