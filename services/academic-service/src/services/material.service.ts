import path from 'path';
import prisma from '../config/database';
import { ExtractionStatus, MaterialType } from '../generated/client';
import { AppError } from '../middlewares/error.middleware';
import { storageProvider } from '../utils/storage.provider';
import { extractTextFromFileBuffer } from '../utils/text-extractor';

export class MaterialService {
  /**
   * Lấy danh sách tài liệu, slide bài giảng, ghi chú của một môn học
   */
  async listCourseMaterials(
    userId: bigint,
    courseId: bigint,
    filters?: {
      materialType?: MaterialType;
      category?: string;
    }
  ) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, user_id: true, name: true },
    });

    if (!course || course.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }

    const whereClause: any = {
      course_id: courseId,
      user_id: userId,
    };

    if (filters?.materialType) {
      whereClause.material_type = filters.materialType;
    }
    if (filters?.category) {
      whereClause.category = filters.category.trim().toUpperCase();
    }

    const materials = await prisma.courseMaterial.findMany({
      where: whereClause,
      orderBy: { created_at: 'desc' },
    });

    return materials.map((m) => this.formatMaterialSummary(m));
  }

  /**
   * Tạo tài liệu mới cho môn học:
   * - FILE: Lưu tệp qua StorageProvider & bóc tách sẵn văn bản PDF/DOCX/TXT cho AI Service
   * - LINK: Lưu đường dẫn tài liệu tham khảo bên ngoài
   * - NOTE: Lưu ghi chú bài giảng trực tiếp
   */
  async createCourseMaterial(
    userId: bigint,
    courseId: bigint,
    params: {
      title?: string;
      materialType?: 'FILE' | 'LINK' | 'NOTE';
      category?: string | null;
      url?: string | null;
      content?: string | null;
      file?: Express.Multer.File;
    }
  ) {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, user_id: true },
    });

    if (!course || course.user_id !== userId) {
      throw new AppError(404, 'ERR_ACAD_COURSE_NOT_FOUND', 'Không tìm thấy môn học.');
    }

    const category = params.category ? params.category.trim().toUpperCase() : 'REFERENCE';

    // 1. Trường hợp có tệp đính kèm (FILE)
    if (params.file) {
      const file = params.file;
      const defaultTitle = path.basename(file.originalname, path.extname(file.originalname));
      const title = (params.title || defaultTitle || file.originalname).trim();

      const stored = await storageProvider.saveFile({
        buffer: file.buffer,
        originalFilename: file.originalname,
        mimeType: file.mimetype,
        subFolder: `courses/${courseId.toString()}`,
      });

      try {
        const extraction = await extractTextFromFileBuffer(
          file.buffer,
          file.originalname,
          file.mimetype
        );

        // Nếu tệp không hỗ trợ trích xuất tự động nhưng sinh viên gửi kèm ghi chú tóm tắt, lưu ghi chú vào extracted_text
        const finalExtractedText =
          extraction.extractedText || (params.content ? params.content.trim() : null);
        const finalExtractionStatus = extraction.extractedText
          ? extraction.status
          : finalExtractedText
            ? ExtractionStatus.SUCCESS
            : extraction.status;

        const created = await prisma.courseMaterial.create({
          data: {
            course_id: courseId,
            user_id: userId,
            title,
            material_type: MaterialType.FILE,
            category,
            storage_provider: stored.provider,
            file_path: stored.filePath,
            original_filename: file.originalname,
            mime_type: file.mimetype,
            file_size: stored.fileSize,
            extracted_text: finalExtractedText,
            extraction_status: finalExtractionStatus,
          },
        });

        return this.formatMaterialSummary(created);
      } catch (dbErr) {
        await storageProvider.deleteFile(stored.filePath);
        throw dbErr;
      }
    }

    // 2. Trường hợp đường dẫn tham khảo (LINK)
    if (params.materialType === 'LINK' || params.url) {
      const rawUrl = params.url?.trim();
      if (!rawUrl || !/^https?:\/\/.+/i.test(rawUrl)) {
        throw new AppError(
          400,
          'ERR_ACAD_INVALID_MATERIAL_URL',
          'Đường dẫn tài liệu tham khảo (url) phải bắt đầu bằng http:// hoặc https://.'
        );
      }
      if (!params.title?.trim()) {
        throw new AppError(
          400,
          'ERR_VALIDATION',
          'Vui lòng nhập tiêu đề (title) cho đường dẫn tài liệu.'
        );
      }

      const noteContent = params.content?.trim() || null;
      const created = await prisma.courseMaterial.create({
        data: {
          course_id: courseId,
          user_id: userId,
          title: params.title.trim(),
          material_type: MaterialType.LINK,
          category,
          storage_provider: 'NONE',
          file_path: rawUrl,
          extracted_text: noteContent,
          extraction_status: noteContent
            ? ExtractionStatus.SUCCESS
            : ExtractionStatus.NONE,
        },
      });

      return this.formatMaterialSummary(created);
    }

    // 3. Trường hợp ghi chú văn bản trực tiếp (NOTE)
    if (params.materialType === 'NOTE' || params.content) {
      const textContent = params.content?.trim();
      if (!textContent) {
        throw new AppError(
          400,
          'ERR_VALIDATION',
          'Nội dung ghi chú môn học (content) không được để trống.'
        );
      }
      if (!params.title?.trim()) {
        throw new AppError(
          400,
          'ERR_VALIDATION',
          'Vui lòng nhập tiêu đề (title) cho ghi chú.'
        );
      }

      const created = await prisma.courseMaterial.create({
        data: {
          course_id: courseId,
          user_id: userId,
          title: params.title.trim(),
          material_type: MaterialType.NOTE,
          category: params.category ? category : 'NOTE',
          storage_provider: 'NONE',
          file_size: Buffer.byteLength(textContent, 'utf-8'),
          mime_type: 'text/plain',
          extracted_text: textContent,
          extraction_status: ExtractionStatus.SUCCESS,
        },
      });

      return this.formatMaterialSummary(created);
    }

    throw new AppError(
      400,
      'ERR_ACAD_MISSING_MATERIAL_DATA',
      'Vui lòng tải lên tệp tin (file), hoặc cung cấp đường dẫn (url), hoặc nội dung ghi chú (content).'
    );
  }

  /**
   * Lấy thông tin chi tiết tài liệu để tải tệp hoặc đọc toàn văn ghi chú
   */
  async getMaterialForDownload(userId: bigint, materialId: bigint) {
    const material = await prisma.courseMaterial.findUnique({
      where: { id: materialId },
    });

    if (!material || material.user_id !== userId) {
      throw new AppError(
        404,
        'ERR_ACAD_MATERIAL_NOT_FOUND',
        'Không tìm thấy tài liệu môn học.'
      );
    }

    if (material.material_type === MaterialType.FILE && material.file_path) {
      return {
        isFileDownload: true as const,
        absolutePath: storageProvider.getAbsolutePath(material.file_path),
        originalFilename: material.original_filename || 'document',
        mimeType: material.mime_type || 'application/octet-stream',
      };
    }

    return {
      isFileDownload: false as const,
      material: {
        ...this.formatMaterialSummary(material),
        content: material.extracted_text,
      },
    };
  }

  /**
   * Xóa tài liệu môn học & xóa tệp vật lý tương ứng
   */
  async deleteMaterial(userId: bigint, materialId: bigint) {
    const existing = await prisma.courseMaterial.findUnique({
      where: { id: materialId },
    });

    if (!existing || existing.user_id !== userId) {
      throw new AppError(
        404,
        'ERR_ACAD_MATERIAL_NOT_FOUND',
        'Không tìm thấy tài liệu môn học.'
      );
    }

    if (
      existing.material_type === MaterialType.FILE &&
      existing.storage_provider === 'LOCAL' &&
      existing.file_path
    ) {
      await storageProvider.deleteFile(existing.file_path);
    }

    await prisma.courseMaterial.delete({
      where: { id: materialId },
    });
  }

  private formatMaterialSummary(m: any) {
    const text = m.extracted_text ? String(m.extracted_text) : '';
    return {
      id: m.id.toString(),
      courseId: m.course_id.toString(),
      title: m.title,
      materialType: m.material_type,
      category: m.category,
      storageProvider: m.storage_provider,
      originalFilename: m.original_filename,
      mimeType: m.mime_type,
      fileSize: m.file_size,
      externalUrl: m.material_type === MaterialType.LINK ? m.file_path : null,
      downloadUrl:
        m.material_type === MaterialType.FILE
          ? `/api/v1/academic/materials/${m.id.toString()}/download`
          : m.material_type === MaterialType.LINK
            ? m.file_path
            : null,
      extractionStatus: m.extraction_status,
      hasExtractedText: text.length > 0,
      extractedTextLength: text.length,
      previewText: text.length > 250 ? `${text.slice(0, 250)}...` : text || null,
      createdAt: m.created_at,
      updatedAt: m.updated_at,
    };
  }
}

export const materialService = new MaterialService();
