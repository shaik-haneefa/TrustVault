const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require('@aws-sdk/client-s3');
const AppError = require('../utils/AppError');

function generateStorageKey() {
  return `documents/${crypto.randomUUID()}`;
}

function parseS3Credentials(rawCredentials) {
  if (!rawCredentials || rawCredentials.startsWith('replace_with_')) {
    return null;
  }
  try {
    const parsed = JSON.parse(rawCredentials);
    if (!parsed.bucket || !parsed.accessKeyId || !parsed.secretAccessKey) {
      return null;
    }
    return {
      bucket: parsed.bucket,
      region: parsed.region || 'auto',
      endpoint: parsed.endpoint || undefined,
      accessKeyId: parsed.accessKeyId,
      secretAccessKey: parsed.secretAccessKey,
    };
  } catch {
    return null;
  }
}

class S3PrivateStorageAdapter {
  constructor(credentials, provider) {
    this.mode = `cloud-${provider}`;
    this.bucket = credentials.bucket;
    this.client = new S3Client({
      region: credentials.region,
      endpoint: credentials.endpoint,
      credentials: {
        accessKeyId: credentials.accessKeyId,
        secretAccessKey: credentials.secretAccessKey,
      },
      forcePathStyle: Boolean(credentials.endpoint),
    });
  }

  async putObject({ storageKey, buffer, mimeType }) {
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
          Body: buffer,
          ContentType: mimeType,
          ACL: 'private',
        })
      );
    } catch (err) {
      console.error('[storage] S3 PutObject failed:', err.message);
      throw new AppError('Failed to store document securely.', 502, 'STORAGE_UPLOAD_FAILED');
    }
  }

  async getObjectStream(storageKey) {
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
        })
      );
      if (!response.Body) {
        throw new AppError('Document file not found in storage.', 404, 'STORAGE_NOT_FOUND');
      }
      return response.Body;
    } catch (err) {
      if (err instanceof AppError) throw err;
      if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) {
        throw new AppError('Document file not found in storage.', 404, 'STORAGE_NOT_FOUND');
      }
      console.error('[storage] S3 GetObject failed:', err.message);
      throw new AppError('Failed to retrieve document securely.', 502, 'STORAGE_READ_FAILED');
    }
  }

  async deleteObject(storageKey) {
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
        })
      );
    } catch (err) {
      console.error('[storage] S3 DeleteObject failed:', err.message);
      throw new AppError('Failed to remove document from storage.', 502, 'STORAGE_DELETE_FAILED');
    }
  }
}

class LocalPrivateDevStorageAdapter {
  constructor(baseDir) {
    this.mode = 'local-dev-adapter';
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  resolveSafePath(storageKey) {
    const fileName = storageKey.replace(/\//g, '_');
    const resolved = path.resolve(this.baseDir, fileName);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new AppError('Invalid storage identifier.', 400, 'INVALID_STORAGE_KEY');
    }
    return resolved;
  }

  async putObject({ storageKey, buffer }) {
    const targetPath = this.resolveSafePath(storageKey);
    await fs.promises.writeFile(targetPath, buffer);
  }

  async getObjectStream(storageKey) {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.promises.access(targetPath, fs.constants.R_OK);
    } catch {
      throw new AppError('Document file not found in storage.', 404, 'STORAGE_NOT_FOUND');
    }
    return fs.createReadStream(targetPath);
  }

  async deleteObject(storageKey) {
    const targetPath = this.resolveSafePath(storageKey);
    try {
      await fs.promises.unlink(targetPath);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        throw new AppError('Failed to remove document from storage.', 502, 'STORAGE_DELETE_FAILED');
      }
    }
  }
}

class InMemoryTestStorageAdapter {
  constructor() {
    this.mode = 'memory-test-adapter';
    this.objects = new Map();
  }

  async putObject({ storageKey, buffer, mimeType }) {
    this.objects.set(storageKey, { buffer: Buffer.from(buffer), mimeType });
  }

  async getObjectStream(storageKey) {
    const entry = this.objects.get(storageKey);
    if (!entry) {
      throw new AppError('Document file not found in storage.', 404, 'STORAGE_NOT_FOUND');
    }
    return Readable.from(entry.buffer);
  }

  async deleteObject(storageKey) {
    this.objects.delete(storageKey);
  }

  hasObject(storageKey) {
    return this.objects.has(storageKey);
  }
}

function createStorageService(config = {}) {
  const nodeEnv = config.nodeEnv || process.env.NODE_ENV || 'development';
  const provider = config.storageProvider || process.env.PRIVATE_STORAGE_PROVIDER || 'r2';
  const s3Creds = parseS3Credentials(process.env.PRIVATE_STORAGE_CREDENTIALS);

  if (nodeEnv === 'test') {
    return new InMemoryTestStorageAdapter();
  }

  if (s3Creds) {
    return new S3PrivateStorageAdapter(s3Creds, provider);
  }

  if (nodeEnv === 'production') {
    throw new Error(
      'Private cloud storage credentials (PRIVATE_STORAGE_CREDENTIALS) must be configured in production.'
    );
  }

  console.warn(
    '[storage] Private cloud credentials not configured — using non-public local dev adapter in backend/.private-storage (not production cloud storage).'
  );
  return new LocalPrivateDevStorageAdapter(path.resolve(__dirname, '../../.private-storage'));
}

module.exports = {
  createStorageService,
  generateStorageKey,
  parseS3Credentials,
  S3PrivateStorageAdapter,
  LocalPrivateDevStorageAdapter,
  InMemoryTestStorageAdapter,
};
