import mammoth from 'mammoth';
import path from 'path';
import pdfParse from 'pdf-parse';
import { ExtractionStatus } from '../generated/client';
import { logger } from './logger';

export interface TextExtractionResult {
  extractedText: string | null;
  status: ExtractionStatus;
}

const PLAIN_TEXT_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.csv', '.json']);

/**
 * Chuẩn hóa chuỗi văn bản sau khi bóc tách để lưu PostgreSQL và gửi cho AI Service sạch sẽ
 */
function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, '') // Loại bỏ ký tự NULL gây lỗi chuỗi UTF-8 trong PostgreSQL
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Trích xuất văn bản thuần từ tệp tải lên (PDF, DOCX, TXT/MD/CSV)
 * Không ném ngoại lệ làm hỏng tiến trình upload nếu tệp không đọc được text
 */
export async function extractTextFromFileBuffer(
  buffer: Buffer,
  originalFilename: string,
  mimeType?: string
): Promise<TextExtractionResult> {
  const ext = path.extname(originalFilename || '').toLowerCase();
  const normalizedMime = (mimeType || '').toLowerCase();

  try {
    // 1. Tệp PDF
    if (ext === '.pdf' || normalizedMime === 'application/pdf') {
      const safePdfData = Uint8Array.from(buffer) as unknown as Buffer;
      const parsed = await pdfParse(safePdfData);
      const cleaned = normalizeExtractedText(parsed.text || '');
      if (!cleaned) {
        return {
          extractedText: null,
          status: ExtractionStatus.FAILED,
        };
      }
      return {
        extractedText: cleaned,
        status: ExtractionStatus.SUCCESS,
      };
    }

    // 2. Tệp Word (.docx)
    if (
      ext === '.docx' ||
      normalizedMime ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      const result = await mammoth.extractRawText({ buffer });
      const cleaned = normalizeExtractedText(result.value || '');
      return {
        extractedText: cleaned || null,
        status: cleaned ? ExtractionStatus.SUCCESS : ExtractionStatus.FAILED,
      };
    }

    // 3. Các tệp văn bản thuần (.txt, .md, .csv, .json)
    if (PLAIN_TEXT_EXTENSIONS.has(ext) || normalizedMime.startsWith('text/')) {
      const cleaned = normalizeExtractedText(buffer.toString('utf-8'));
      return {
        extractedText: cleaned || null,
        status: cleaned ? ExtractionStatus.SUCCESS : ExtractionStatus.NONE,
      };
    }

    // 4. Các định dạng khác (PPTX, ảnh, ZIP...) chưa hỗ trợ bóc tách trực tiếp
    return {
      extractedText: null,
      status: ExtractionStatus.UNSUPPORTED,
    };
  } catch (error) {
    logger.warn(`Failed to extract text from file "${originalFilename}":`, error);
    return {
      extractedText: null,
      status: ExtractionStatus.FAILED,
    };
  }
}
