import { randomUUID } from 'node:crypto';
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ERROR_CODES } from '@/common/errors/error-codes';
import { DomainException } from '@/common/result/result';
import type {
  PresignUploadInput,
  PresignUploadOutput,
  StoragePort,
} from '../application/ports/storage.port';

@Injectable()
export class S3StorageService implements StoragePort {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly endpoint: string;

  constructor(private readonly config: ConfigService) {
    this.endpoint = this.config.get<string>(
      'S3_ENDPOINT',
      'http://localhost:9000',
    );
    const region = this.config.get<string>('S3_REGION', 'us-east-1');
    this.bucket = this.config.get<string>('S3_BUCKET', 'aegisops-evidence');
    const accessKeyId = this.config.get<string>('S3_ACCESS_KEY', '');
    const secretAccessKey = this.config.get<string>('S3_SECRET_KEY', '');
    const forcePathStyle = this.config.get<boolean>('S3_FORCE_PATH_STYLE', true);

    this.client = new S3Client({
      region,
      endpoint: this.endpoint,
      forcePathStyle,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  async createPresignedUpload(
    input: PresignUploadInput,
  ): Promise<PresignUploadOutput> {
    const safeName = input.fileName
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120);
    const objectKey = `workspaces/${input.workspaceId}/handovers/${input.handoverId}/${randomUUID()}-${safeName}`;
    const expiresInSeconds = 300;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
      ContentType: input.contentType,
    });

    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: expiresInSeconds,
    });

    const normalizedEndpoint = this.endpoint.replace(/\/+$/, '');
    const publicUrl = `${normalizedEndpoint}/${this.bucket}/${objectKey}`;

    return {
      uploadUrl,
      objectKey,
      publicUrl,
      expiresInSeconds,
    };
  }

  async verifyObjectExists(
    workspaceId: string,
    objectKey: string,
  ): Promise<boolean> {
    const expectedPrefix = `workspaces/${workspaceId}/`;
    if (!objectKey.startsWith(expectedPrefix) || objectKey.includes('..')) {
      throw new DomainException({
        code: ERROR_CODES.STORAGE_INVALID_OBJECT_KEY,
        httpStatus: HttpStatus.BAD_REQUEST,
        params: { objectKey },
      });
    }

    try {
      await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );
      return true;
    } catch {
      return false;
    }
  }
}
