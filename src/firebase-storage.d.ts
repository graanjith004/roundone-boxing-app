declare module 'firebase/storage' {
  import type { FirebaseApp } from 'firebase/app';

  export interface FirebaseStorage {
    app: FirebaseApp;
  }
  export interface StorageReference {
    fullPath: string;
  }
  export interface UploadMetadata {
    contentType?: string;
  }
  export interface UploadTaskSnapshot {
    bytesTransferred: number;
    totalBytes: number;
  }
  export interface UploadTask {
    on(
      event: 'state_changed',
      next?: (snapshot: UploadTaskSnapshot) => void,
      error?: (error: unknown) => void,
      complete?: () => void,
    ): () => void;
  }

  export function getStorage(app?: FirebaseApp): FirebaseStorage;
  export function ref(storage: FirebaseStorage, url?: string): StorageReference;
  export function uploadBytes(
    ref: StorageReference,
    data: Blob | Uint8Array | ArrayBuffer,
    metadata?: UploadMetadata,
  ): Promise<unknown>;
  export function uploadBytesResumable(
    ref: StorageReference,
    data: Blob | Uint8Array | ArrayBuffer,
    metadata?: UploadMetadata,
  ): UploadTask;
}
