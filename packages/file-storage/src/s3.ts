import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { Readable } from 'node:stream';
import type { FileStorage, S3StorageOptions, StoredObject } from './index.js';

export type { S3StorageOptions } from './index.js';

/** Was `S3FileStorage` vom Client braucht; in Tests ein Fake ohne Netz. */
export type S3SendClient = { send(command: unknown): Promise<unknown> };

/**
 * S3-kompatibler Speicher (AWS S3, Cloudflare R2, MinIO). Braucht `@aws-sdk/client-s3` (optionale Peer-Abhängigkeit).
 * Meist über `createFileStorageFromEnv` mit `STORAGE_DRIVER=s3|r2|minio`.
 */
export class S3FileStorage implements FileStorage {
  private readonly client: S3SendClient;
  private readonly bucket: string;

  constructor(options: S3StorageOptions & { client?: S3SendClient }) {
    this.bucket = options.bucket;
    this.client =
      options.client ??
      new S3Client({
        region: options.region,
        endpoint: options.endpoint || undefined,
        forcePathStyle: options.forcePathStyle ?? !!options.endpoint,
        credentials: options.credentials,
      });
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  async getStream(key: string): Promise<Readable> {
    const out = (await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }))) as { Body?: unknown };
    if (!out.Body) throw new Error('file-storage: S3 empty body');
    return out.Body as Readable;
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async *list(prefix: string): AsyncIterable<StoredObject> {
    let token: string | undefined;
    do {
      const out = (await this.client.send(
        new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix, ContinuationToken: token }),
      )) as { Contents?: { Key?: string; Size?: number; LastModified?: Date }[]; IsTruncated?: boolean; NextContinuationToken?: string };
      for (const item of out.Contents ?? []) {
        if (item.Key && !item.Key.endsWith('/')) yield { key: item.Key, size: item.Size ?? 0, mtime: item.LastModified ?? new Date(0) };
      }
      token = out.IsTruncated ? out.NextContinuationToken : undefined;
    } while (token);
  }

  async stat(key: string): Promise<StoredObject | null> {
    try {
      const out = (await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }))) as {
        ContentLength?: number;
        LastModified?: Date;
      };
      return { key, size: out.ContentLength ?? 0, mtime: out.LastModified ?? new Date(0) };
    } catch (err) {
      const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (e.name === 'NotFound' || e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) return null;
      throw err;
    }
  }
}
