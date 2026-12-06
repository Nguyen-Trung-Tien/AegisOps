export const STORAGE_PORT = Symbol('STORAGE_PORT');

export interface PresignUploadInput {
  workspaceId: string;
  handoverId: string;
  fileName: string;
  contentType: string;
}

export interface PresignUploadOutput {
  uploadUrl: string;
  objectKey: string;
  publicUrl: string;
  expiresInSeconds: number;
}

export interface StoragePort {
  createPresignedUpload(input: PresignUploadInput): Promise<PresignUploadOutput>;
  verifyObjectExists(workspaceId: string, objectKey: string): Promise<boolean>;
}
