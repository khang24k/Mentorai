import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { env } from '../config/env';
import { AppError } from '../middlewares/error.middleware';

export interface SaveFileParams {
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
  subFolder?: string;
}

export interface StoredFileResult {
  provider: 'LOCAL' | 'S3' | 'SUPABASE';
  filePath: string; // Đường dẫn tương đối bên trong storage root
  fileSize: number;
}

export interface IStorageProvider {
  readonly providerName: 'LOCAL' | 'S3' | 'SUPABASE';
  saveFile(params: SaveFileParams): Promise<StoredFileResult>;
  deleteFile(filePath: string): Promise<void>;
  getAbsolutePath(filePath: string): string;
}

/**
 * Triển khai lưu trữ tệp trên ổ đĩa cục bộ (uploads/) cho môi trường dev / container
 * Có thể thay thế bằng S3StorageProvider / SupabaseStorageProvider ở production mà không đổi tầng Service
 */
export class LocalDiskStorageProvider implements IStorageProvider {
  public readonly providerName = 'LOCAL' as const;
  private readonly rootDir: string;

  constructor(rootDir: string = env.UPLOAD_DIR) {
    this.rootDir = path.resolve(rootDir);
    if (!fs.existsSync(this.rootDir)) {
      fs.mkdirSync(this.rootDir, { recursive: true });
    }
  }

  async saveFile(params: SaveFileParams): Promise<StoredFileResult> {
    const ext = path.extname(params.originalFilename).toLowerCase();
    const baseName = path
      .basename(params.originalFilename, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 60);

    const uniqueSuffix = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const safeFileName = `${baseName || 'file'}_${uniqueSuffix}${ext}`;

    const cleanSubFolder = params.subFolder
      ? params.subFolder.replace(/[^a-zA-Z0-9/_-]/g, '')
      : 'materials';

    const targetDir = path.resolve(this.rootDir, cleanSubFolder);
    this.assertInsideRoot(targetDir);

    await fs.promises.mkdir(targetDir, { recursive: true });

    const fullPath = path.resolve(targetDir, safeFileName);
    this.assertInsideRoot(fullPath);

    await fs.promises.writeFile(fullPath, params.buffer);

    const relativePath = path.relative(this.rootDir, fullPath).split(path.sep).join('/');

    return {
      provider: this.providerName,
      filePath: relativePath,
      fileSize: params.buffer.length,
    };
  }

  async deleteFile(filePath: string): Promise<void> {
    if (!filePath) return;
    try {
      const fullPath = this.getAbsolutePath(filePath);
      if (fs.existsSync(fullPath)) {
        await fs.promises.unlink(fullPath);
      }
    } catch (_err) {
      // Bỏ qua nếu tệp vật lý đã bị xóa trước đó
    }
  }

  getAbsolutePath(filePath: string): string {
    const resolved = path.resolve(this.rootDir, filePath);
    this.assertInsideRoot(resolved);
    return resolved;
  }

  private assertInsideRoot(targetPath: string) {
    const relative = path.relative(this.rootDir, targetPath);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new AppError(400, 'ERR_ACAD_INVALID_PATH', 'Đường dẫn tệp tin không hợp lệ.');
    }
  }
}

export const storageProvider: IStorageProvider = new LocalDiskStorageProvider();

