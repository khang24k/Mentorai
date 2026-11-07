import multer from 'multer';
import path from 'path';
import { env } from '../config/env';
import { AppError } from './error.middleware';

const ALLOWED_CURRICULUM_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv', '.json']);

export const curriculumUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB cho file Niên giám Excel/JSON
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_CURRICULUM_EXTENSIONS.has(ext)) {
      return cb(
        new AppError(
          400,
          'ERR_ACAD_INVALID_FILE',
          'Chỉ hỗ trợ tệp nhập Niên giám định dạng .xlsx, .xls, .csv hoặc .json'
        )
      );
    }
    cb(null, true);
  },
});

export const materialUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024,
  },
});

