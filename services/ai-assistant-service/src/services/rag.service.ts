import prisma from '../config/database';
import { env } from '../config/env';
import { AcademicChunkType } from '../generated/client';
import {
  AcademicKnowledgeSnapshot,
  AcademicMaterialContent,
  CitationSource,
} from '../types';
import {
  chunkMaterialText,
  computeBm25Scores,
  computeSha256,
  cosineSimilarity,
  reciprocalRankFusion,
  sanitizeText,
} from '../utils/text-chunker.util';
import { internalClientService } from './internal-client.service';
import { openRouterService } from './openrouter.service';
import { logger } from '../utils/logger';

export interface IndexedMaterialResult {
  material: AcademicMaterialContent;
  contentHash: string;
  chunkCount: number;
  reindexed: boolean;
  hasEmbeddings: boolean;
}

export interface RetrievedChunkItem {
  chunkId: string;
  materialId: string;
  courseId: string;
  title: string;
  chunkIndex: number;
  chunkText: string;
  contextualText: string;
  score: number;
}

export interface AcademicKnowledgeDoc {
  sourceType: AcademicChunkType;
  sourceKey: string;
  title: string;
  text: string;
  metadata: Record<string, any>;
}

export interface RetrievedAcademicChunkItem {
  chunkId: string;
  sourceType: AcademicChunkType;
  sourceKey: string;
  title: string;
  chunkText: string;
  score: number;
  metadata: Record<string, any>;
}

const PREREQ_LABEL: Record<string, string> = {
  PREVIOUS: 'Học trước (a)',
  PREREQUISITE: 'Tiên quyết (b)',
  COREQUISITE: 'Song hành (c)',
};

const COURSE_STATUS_LABEL: Record<string, string> = {
  PLANNED: 'Dự kiến',
  IN_PROGRESS: 'Đang học',
  PASSED: 'Đã qua môn (Đạt)',
  FAILED: 'Không đạt / Nợ môn',
  WITHDRAWN: 'Đã rút',
};

export class RagService {
  private pendingAcademicSyncTimers = new Map<string, NodeJS.Timeout>();
  private inFlightAcademicSyncUsers = new Set<string>();
  private rerunAcademicSyncUsers = new Map<string, { force: boolean; reason: string }>();

  /**
   * Lấy tài liệu từ academic-service, kiểm tra SHA-256 content_hash, chunk & embed nếu có thay đổi
   */
  async indexMaterial(userId: bigint, materialId: bigint): Promise<IndexedMaterialResult> {
    const material = await internalClientService.getMaterialContent(materialId, userId);
    const cleanText = sanitizeText(material.extractedText || '');

    if (!cleanText) {
      return {
        material,
        contentHash: '',
        chunkCount: 0,
        reindexed: false,
        hasEmbeddings: false,
      };
    }

    const contentHash = computeSha256(cleanText);
    const existingChunks = await prisma.aiDocumentChunk.findMany({
      where: {
        user_id: userId,
        material_id: materialId,
      },
      orderBy: { chunk_index: 'asc' },
      select: {
        id: true,
        content_hash: true,
        embedding_json: true,
      },
    });

    const isSameHash =
      existingChunks.length > 0 && existingChunks.every((c) => c.content_hash === contentHash);
    const allHaveEmbeddings =
      existingChunks.length > 0 &&
      existingChunks.every(
        (c) => Array.isArray(c.embedding_json) && (c.embedding_json as any[]).length > 0
      );

    if (isSameHash && (allHaveEmbeddings || !openRouterService.isConfigured())) {
      return {
        material,
        contentHash,
        chunkCount: existingChunks.length,
        reindexed: false,
        hasEmbeddings: allHaveEmbeddings,
      };
    }

    const chunks = chunkMaterialText(cleanText, {
      courseName: material.course?.name || null,
      materialTitle: material.title,
      chunkSizeTokens: env.RAG_CHUNK_SIZE_TOKENS,
      overlapTokens: env.RAG_CHUNK_OVERLAP_TOKENS,
    });

    const vectors = await openRouterService.createEmbeddings(
      chunks.map((c) => c.contextualText)
    );

    const courseIdBigInt = BigInt(material.courseId);

    await prisma.$transaction(async (tx) => {
      await tx.aiDocumentChunk.deleteMany({
        where: {
          user_id: userId,
          material_id: materialId,
        },
      });

      if (chunks.length > 0) {
        await tx.aiDocumentChunk.createMany({
          data: chunks.map((chunk, idx) => ({
            user_id: userId,
            course_id: courseIdBigInt,
            material_id: materialId,
            content_hash: contentHash,
            chunk_index: chunk.chunkIndex,
            chunk_text: chunk.chunkText,
            contextual_text: chunk.contextualText,
            embedding_json: vectors?.[idx] ?? undefined,
            metadata: {
              title: material.title,
              courseName: material.course?.name || null,
              subjectCode: material.course?.subjectCode || null,
              category: material.category,
              tokenEstimate: chunk.tokenEstimate,
            },
          })),
        });
      }
    });

    return {
      material,
      contentHash,
      chunkCount: chunks.length,
      reindexed: true,
      hasEmbeddings: Boolean(vectors && vectors.length === chunks.length),
    };
  }

  /**
   * Hybrid Search trên Tài liệu môn học: Vector Cosine Similarity + BM25 -> RRF Fusion
   */
  async hybridSearch(options: {
    userId: bigint;
    query: string;
    courseId?: bigint | null;
    materialIds?: bigint[];
    topK?: number;
  }): Promise<{
    chunks: RetrievedChunkItem[];
    citations: CitationSource[];
    mode: 'HYBRID_VECTOR_BM25' | 'LEXICAL_BM25';
  }> {
    const topK = options.topK ?? env.RAG_TOP_K;

    if (options.materialIds && options.materialIds.length > 0) {
      for (const mId of options.materialIds) {
        await this.indexMaterial(options.userId, mId).catch(() => null);
      }
    }

    const whereClause: any = {
      user_id: options.userId,
    };
    if (options.materialIds && options.materialIds.length > 0) {
      whereClause.material_id = { in: options.materialIds };
    } else if (options.courseId !== undefined && options.courseId !== null) {
      whereClause.course_id = options.courseId;
    }

    const candidateChunks = await prisma.aiDocumentChunk.findMany({
      where: whereClause,
      orderBy: [{ material_id: 'asc' }, { chunk_index: 'asc' }],
      take: 400,
    });

    if (candidateChunks.length === 0) {
      return {
        chunks: [],
        citations: [],
        mode: 'LEXICAL_BM25',
      };
    }

    const chunkMap = new Map<string, (typeof candidateChunks)[0]>();
    for (const c of candidateChunks) {
      chunkMap.set(c.id.toString(), c);
    }

    const bm25Scores = computeBm25Scores(
      options.query,
      candidateChunks.map((c) => ({
        id: c.id.toString(),
        text: c.contextual_text,
      }))
    );
    const bm25Ranked = Array.from(bm25Scores.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);

    const chunksWithVectors = candidateChunks.filter(
      (c) => Array.isArray(c.embedding_json) && (c.embedding_json as any[]).length > 0
    );

    let vectorRanked: string[] = [];
    let usedVector = false;

    if (chunksWithVectors.length > 0 && openRouterService.isConfigured()) {
      const queryVectors = await openRouterService.createEmbeddings([options.query]);
      if (queryVectors && queryVectors[0]) {
        usedVector = true;
        const qVec = queryVectors[0];
        const simPairs = chunksWithVectors
          .map((c) => ({
            id: c.id.toString(),
            sim: cosineSimilarity(qVec, c.embedding_json as number[]),
          }))
          .filter((item) => item.sim > 0.15)
          .sort((a, b) => b.sim - a.sim);
        vectorRanked = simPairs.map((item) => item.id);
      }
    }

    const rankedLists: string[][] = [];
    if (vectorRanked.length > 0) rankedLists.push(vectorRanked);
    if (bm25Ranked.length > 0) rankedLists.push(bm25Ranked);

    let orderedIds: string[] = [];
    const rrfScores = reciprocalRankFusion(rankedLists, 60);

    if (rrfScores.size > 0) {
      orderedIds = Array.from(rrfScores.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, topK)
        .map(([id]) => id);
    } else {
      orderedIds = candidateChunks.slice(0, topK).map((c) => c.id.toString());
    }

    const retrieved: RetrievedChunkItem[] = [];
    const citations: CitationSource[] = [];

    for (const id of orderedIds) {
      const row = chunkMap.get(id);
      if (!row) continue;
      const meta = (row.metadata || {}) as Record<string, any>;
      const title = String(meta.title || `Tài liệu #${row.material_id.toString()}`);
      const score = Number((rrfScores.get(id) ?? 0.01).toFixed(4));

      retrieved.push({
        chunkId: row.id.toString(),
        materialId: row.material_id.toString(),
        courseId: row.course_id.toString(),
        title,
        chunkIndex: row.chunk_index,
        chunkText: row.chunk_text,
        contextualText: row.contextual_text,
        score,
      });

      citations.push({
        materialId: row.material_id.toString(),
        courseId: row.course_id.toString(),
        title,
        chunkIndex: row.chunk_index,
        score,
        excerpt:
          row.chunk_text.length > 180
            ? `${row.chunk_text.slice(0, 180).trim()}...`
            : row.chunk_text,
      });
    }

    return {
      chunks: retrieved,
      citations,
      mode: usedVector ? 'HYBRID_VECTOR_BM25' : 'LEXICAL_BM25',
    };
  }

  // =========================================================================
  // KHO TRI THỨC HỌC VỤ: NIÊN GIÁM, HỌC KỲ & MÔN HỌC (ĐIỂM SỐ)
  // =========================================================================

  buildAcademicKnowledgeDocuments(
    snapshot: AcademicKnowledgeSnapshot
  ): AcademicKnowledgeDoc[] {
    const docs: AcademicKnowledgeDoc[] = [];

    // 1. Tổng quan Niên giám & CPA tích lũy
    if (snapshot.curriculum) {
      const c = snapshot.curriculum;
      const semLines = c.semesters.map((s) => {
        const totalCredits = s.groups.reduce(
          (sum, g) =>
            sum +
            (g.groupType === 'COMPULSORY'
              ? g.courses.reduce((cs, cr) => cs + (cr.isConditional ? 0 : cr.credits), 0)
              : g.requiredCredits),
          0
        );
        const totalCourses = s.groups.reduce((sum, g) => sum + g.courses.length, 0);
        return `- ${s.name} (Kỳ ${s.semesterOrder}): ${totalCourses} học phần (~${totalCredits} tín chỉ)`;
      });

      docs.push({
        sourceType: AcademicChunkType.CURRICULUM_OVERVIEW,
        sourceKey: 'curriculum:overview',
        title: `Tổng quan Niên giám: ${c.name}`,
        text: [
          `[Niên giám / Khung chương trình đào tạo] ${c.name}`,
          c.university ? `Trường: ${c.university}` : null,
          c.major ? `Ngành học: ${c.major}` : null,
          c.cohort ? `Khóa: ${c.cohort}` : null,
          `Tổng tín chỉ yêu cầu: ${c.totalRequiredCredits}`,
          `Tín chỉ đã tích lũy: ${snapshot.overall.accumulatedCredits}/${snapshot.overall.totalRequiredCredits}`,
          `CPA tích lũy: hệ 4 = ${snapshot.overall.cpa4 ?? 'Chưa có'}, hệ 10 = ${
            snapshot.overall.cpa10 ?? 'Chưa có'
          }, Học lực: ${snapshot.overall.academicStanding || 'Chưa xếp loại'}`,
          semLines.length > 0 ? `Cấu trúc học kỳ dự kiến:\n${semLines.join('\n')}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
        metadata: { curriculumId: c.id },
      });

      // 2. Chi tiết từng học kỳ dự kiến trong Niên giám (môn bắt buộc/tự chọn, tiên quyết)
      for (const sem of c.semesters) {
        const groupTexts = sem.groups.map((g) => {
          const groupLabel =
            g.groupType === 'COMPULSORY'
              ? `${g.name} (Bắt buộc)`
              : `${g.name} (Tự chọn - yêu cầu ${g.requiredCredits} TC)`;
          const courseLines = g.courses.map((cc) => {
            const prereqText =
              cc.prerequisites.length > 0
                ? ` | Điều kiện: ${cc.prerequisites
                    .map(
                      (p) =>
                        `${PREREQ_LABEL[p.type] || p.type}: ${p.requiredCourseName} (${p.requiredSubjectCode})`
                    )
                    .join(', ')}`
                : '';
            const statusFlag = cc.isPassed ? 'Đã đạt' : 'Chưa đạt';
            const condFlag = cc.isConditional ? ' [Học phần điều kiện *]' : '';
            return `  * ${cc.subjectCode}${cc.courseCode ? `/${cc.courseCode}` : ''} - ${
              cc.name
            }: ${cc.credits} TC (LT: ${cc.theoryPeriods}, TH: ${cc.practicePeriods})${condFlag} — ${statusFlag}${prereqText}`;
          });
          return `${groupLabel}:\n${courseLines.join('\n')}`;
        });

        docs.push({
          sourceType: AcademicChunkType.CURRICULUM_SEMESTER,
          sourceKey: `curriculum:sem:${sem.semesterOrder}`,
          title: `Niên giám ${sem.name} (Kỳ ${sem.semesterOrder})`,
          text: [
            `[Niên giám - ${sem.name} (Thứ tự kỳ ${sem.semesterOrder})]`,
            `Chương trình: ${c.name}${c.major ? ` - Ngành ${c.major}` : ''}`,
            ...groupTexts,
          ].join('\n'),
          metadata: {
            curriculumId: c.id,
            semesterOrder: sem.semesterOrder,
            semesterName: sem.name,
          },
        });
      }
    }

    // 3. Từng học kỳ thực tế & Bảng điểm môn học
    for (const sem of snapshot.semesters) {
      const courseSummaryLines = sem.courses.map((c) => {
        const scorePart =
          c.finalScore10 !== null
            ? `Điểm TK: ${c.finalScore10}/10 (${c.finalScore4 ?? '—'}/4, ${
                c.letterGrade || '—'
              })`
            : c.currentProvisionalAverage10 !== null
              ? `Điểm tạm tính: ${c.currentProvisionalAverage10}/10`
              : 'Chưa có điểm';
        return `  * ${c.subjectCode ? `[${c.subjectCode}] ` : ''}${c.name} (${c.credits} TC, ${
          COURSE_STATUS_LABEL[c.status] || c.status
        }): ${scorePart}`;
      });

      docs.push({
        sourceType: AcademicChunkType.SEMESTER_SUMMARY,
        sourceKey: `semester:${sem.id}`,
        title: `Học kỳ: ${sem.name}`,
        text: [
          `[Học kỳ thực tế] ${sem.name} (Thứ tự ${sem.termOrder})`,
          sem.academicYear ? `Năm học: ${sem.academicYear}` : null,
          `Trạng thái: ${sem.status}`,
          sem.startDate || sem.endDate
            ? `Thời gian: ${sem.startDate || '?'} đến ${sem.endDate || '?'}`
            : null,
          `GPA học kỳ: hệ 4 = ${sem.semesterGpa4 ?? 'Chưa có'}, hệ 10 = ${
            sem.semesterGpa10 ?? 'Chưa có'
          }, Tín chỉ đạt: ${sem.earnedCredits ?? 0}`,
          sem.targetGpa4 !== null ? `GPA mục tiêu: ${sem.targetGpa4}` : null,
          courseSummaryLines.length > 0
            ? `Danh sách môn học (${sem.courses.length} môn):\n${courseSummaryLines.join('\n')}`
            : 'Chưa đăng ký môn học nào trong kỳ này.',
        ]
          .filter(Boolean)
          .join('\n'),
        metadata: {
          semesterId: sem.id,
          termOrder: sem.termOrder,
          status: sem.status,
        },
      });

      // 4. Chi tiết từng môn học & điểm thành phần
      for (const c of sem.courses) {
        const compLines = c.gradeComponents.map(
          (gc) =>
            `  * ${gc.name} (Trọng số ${gc.weightPercent}%${
              gc.isFinalExam ? ', Cuối kỳ' : ''
            }): ${gc.score !== null ? `${gc.score}/10` : 'Chưa có điểm'}`
        );
        const schedLines = c.schedules.map(
          (s) =>
            `  * ${s.dayLabel} ${s.startTime}-${s.endTime} (${s.sessionType})${
              s.room ? ` tại phòng ${s.room}` : ''
            }`
        );

        docs.push({
          sourceType: AcademicChunkType.COURSE_DETAIL,
          sourceKey: `course:${c.id}`,
          title: `Môn học: ${c.name} (${sem.name})`,
          text: [
            `[Môn học & Điểm số] ${c.name}${c.subjectCode ? ` (Mã môn: ${c.subjectCode})` : ''}`,
            `Học kỳ: ${sem.name}${sem.academicYear ? ` (${sem.academicYear})` : ''}`,
            c.classCode ? `Mã lớp học phần: ${c.classCode}` : null,
            `Số tín chỉ: ${c.credits}${c.isConditional ? ' (Học phần điều kiện)' : ''}`,
            `Trạng thái: ${COURSE_STATUS_LABEL[c.status] || c.status}`,
            c.instructorName ? `Giảng viên: ${c.instructorName}` : null,
            `Điểm tổng kết: ${c.finalScore10 ?? 'Chưa có'}/10 | Hệ 4: ${
              c.finalScore4 ?? 'Chưa có'
            } | Điểm chữ: ${c.letterGrade || 'Chưa có'} | Kết quả: ${
              c.isPass === true ? 'Đạt' : c.isPass === false ? 'Không đạt' : 'Đang học/Chưa chốt'
            }`,
            c.currentProvisionalAverage10 !== null
              ? `Điểm trung bình thành phần tạm tính: ${c.currentProvisionalAverage10}/10`
              : null,
            c.targetLetterGrade ? `Điểm chữ mục tiêu: ${c.targetLetterGrade}` : null,
            compLines.length > 0
              ? `Bảng điểm thành phần:\n${compLines.join('\n')}`
              : 'Chưa thiết lập cột điểm thành phần.',
            schedLines.length > 0 ? `Lịch học:\n${schedLines.join('\n')}` : null,
          ]
            .filter(Boolean)
            .join('\n'),
          metadata: {
            courseId: c.id,
            semesterId: sem.id,
            semesterName: sem.name,
            subjectCode: c.subjectCode,
            status: c.status,
          },
        });
      }
    }

    return docs;
  }

  /**
   * Đồng bộ & Delta Embedding dữ liệu Niên giám, Học kỳ, Môn học (Điểm số) sang ai_academic_chunks
   */
  async syncAcademicKnowledge(userId: bigint, force = false) {
    const snapshot = await internalClientService.getUserAcademicKnowledgeSnapshot(userId);
    const docs = this.buildAcademicKnowledgeDocuments(snapshot);

    const existingRows = await prisma.aiAcademicChunk.findMany({
      where: { user_id: userId },
      select: {
        id: true,
        source_key: true,
        content_hash: true,
        embedding_json: true,
      },
    });
    const existingByKey = new Map(existingRows.map((r) => [r.source_key, r]));

    const nextKeys = new Set(docs.map((d) => d.sourceKey));
    const keysToDelete = existingRows
      .filter((r) => !nextKeys.has(r.source_key))
      .map((r) => r.source_key);

    const docsToProcess: Array<AcademicKnowledgeDoc & { contentHash: string }> = [];
    let skippedCount = 0;

    for (const doc of docs) {
      const contentHash = computeSha256(doc.text);
      const prev = existingByKey.get(doc.sourceKey);
      const prevHasVector =
        Array.isArray(prev?.embedding_json) && (prev.embedding_json as any[]).length > 0;

      if (
        !force &&
        prev &&
        prev.content_hash === contentHash &&
        (prevHasVector || !openRouterService.isConfigured())
      ) {
        skippedCount++;
        continue;
      }
      docsToProcess.push({ ...doc, contentHash });
    }

    let vectors: number[][] | null = null;
    if (docsToProcess.length > 0) {
      vectors = await openRouterService.createEmbeddings(docsToProcess.map((d) => d.text));
    }

    await prisma.$transaction(async (tx) => {
      if (keysToDelete.length > 0) {
        await tx.aiAcademicChunk.deleteMany({
          where: {
            user_id: userId,
            source_key: { in: keysToDelete },
          },
        });
      }

      for (let idx = 0; idx < docsToProcess.length; idx++) {
        const item = docsToProcess[idx];
        const vec = vectors?.[idx];
        await tx.aiAcademicChunk.upsert({
          where: {
            user_id_source_key: {
              user_id: userId,
              source_key: item.sourceKey,
            },
          },
          update: {
            source_type: item.sourceType,
            title: item.title,
            content_hash: item.contentHash,
            chunk_text: item.text,
            embedding_json: vec ?? undefined,
            metadata: item.metadata,
          },
          create: {
            user_id: userId,
            source_type: item.sourceType,
            source_key: item.sourceKey,
            title: item.title,
            content_hash: item.contentHash,
            chunk_text: item.text,
            embedding_json: vec ?? undefined,
            metadata: item.metadata,
          },
        });
      }
    });

    const status = await this.getAcademicKnowledgeStatus(userId);
    return {
      totalDocs: docs.length,
      embeddedOrUpdatedCount: docsToProcess.length,
      skippedUnchangedCount: skippedCount,
      deletedStaleCount: keysToDelete.length,
      hasEmbeddings: Boolean(vectors && vectors.length === docsToProcess.length),
      vectorDimensions: vectors?.[0]?.length ?? null,
      status,
    };
  }

  async getAcademicKnowledgeStatus(userId: bigint) {
    const [academicRows, materialChunksCount] = await Promise.all([
      prisma.aiAcademicChunk.findMany({
        where: { user_id: userId },
        select: {
          source_type: true,
          embedding_json: true,
          updated_at: true,
        },
        orderBy: { updated_at: 'desc' },
      }),
      prisma.aiDocumentChunk.count({
        where: { user_id: userId },
      }),
    ]);

    let curriculumChunks = 0;
    let semesterChunks = 0;
    let courseChunks = 0;
    let embeddedAcademicChunks = 0;

    for (const row of academicRows) {
      if (
        row.source_type === AcademicChunkType.CURRICULUM_OVERVIEW ||
        row.source_type === AcademicChunkType.CURRICULUM_SEMESTER
      ) {
        curriculumChunks++;
      } else if (row.source_type === AcademicChunkType.SEMESTER_SUMMARY) {
        semesterChunks++;
      } else if (row.source_type === AcademicChunkType.COURSE_DETAIL) {
        courseChunks++;
      }
      if (Array.isArray(row.embedding_json) && (row.embedding_json as any[]).length > 0) {
        embeddedAcademicChunks++;
      }
    }

    return {
      totalAcademicChunks: academicRows.length,
      embeddedAcademicChunks,
      curriculumChunks,
      semesterChunks,
      courseChunks,
      materialChunks: materialChunksCount,
      lastSyncedAt: academicRows[0]?.updated_at ?? null,
    };
  }

  /**
   * Tìm kiếm Hybrid RAG trên Niên giám, Học kỳ và Môn học (Điểm số)
   */
  async searchAcademicKnowledge(options: {
    userId: bigint;
    query: string;
    sourceTypes?: AcademicChunkType[];
    topK?: number;
    autoSyncIfEmpty?: boolean;
  }): Promise<{
    chunks: RetrievedAcademicChunkItem[];
    citations: CitationSource[];
    mode: 'HYBRID_VECTOR_BM25' | 'LEXICAL_BM25';
  }> {
    const topK = options.topK ?? env.RAG_TOP_K;

    if (options.autoSyncIfEmpty !== false) {
      const existingCount = await prisma.aiAcademicChunk.count({
        where: { user_id: options.userId },
      });
      if (existingCount === 0) {
        await this.syncAcademicKnowledge(options.userId, false).catch(() => null);
      }
    }

    const whereClause: any = {
      user_id: options.userId,
    };
    if (options.sourceTypes && options.sourceTypes.length > 0) {
      whereClause.source_type = { in: options.sourceTypes };
    }

    const candidates = await prisma.aiAcademicChunk.findMany({
      where: whereClause,
      orderBy: [{ source_type: 'asc' }, { id: 'asc' }],
      take: 300,
    });

    if (candidates.length === 0) {
      return {
        chunks: [],
        citations: [],
        mode: 'LEXICAL_BM25',
      };
    }

    const rowMap = new Map(candidates.map((c) => [c.id.toString(), c]));

    const bm25Scores = computeBm25Scores(
      options.query,
      candidates.map((c) => ({
        id: c.id.toString(),
        text: `${c.title}\n${c.chunk_text}`,
      }))
    );
    const bm25Ranked = Array.from(bm25Scores.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);

    const withVectors = candidates.filter(
      (c) => Array.isArray(c.embedding_json) && (c.embedding_json as any[]).length > 0
    );

    let vectorRanked: string[] = [];
    let usedVector = false;

    if (withVectors.length > 0 && openRouterService.isConfigured()) {
      const qVecs = await openRouterService.createEmbeddings([options.query]);
      if (qVecs && qVecs[0]) {
        usedVector = true;
        const qVec = qVecs[0];
        vectorRanked = withVectors
          .map((c) => ({
            id: c.id.toString(),
            sim: cosineSimilarity(qVec, c.embedding_json as number[]),
          }))
          .filter((x) => x.sim > 0.2)
          .sort((a, b) => b.sim - a.sim)
          .map((x) => x.id);
      }
    }

    const rankedLists: string[][] = [];
    if (vectorRanked.length > 0) rankedLists.push(vectorRanked);
    if (bm25Ranked.length > 0) rankedLists.push(bm25Ranked);

    const rrfScores = reciprocalRankFusion(rankedLists, 60);
    const orderedIds =
      rrfScores.size > 0
        ? Array.from(rrfScores.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, topK)
            .map(([id]) => id)
        : candidates.slice(0, topK).map((c) => c.id.toString());

    const chunks: RetrievedAcademicChunkItem[] = [];
    const citations: CitationSource[] = [];

    for (let idx = 0; idx < orderedIds.length; idx++) {
      const row = rowMap.get(orderedIds[idx]);
      if (!row) continue;
      const meta = (row.metadata || {}) as Record<string, any>;
      const score = Number((rrfScores.get(orderedIds[idx]) ?? 0.01).toFixed(4));

      chunks.push({
        chunkId: row.id.toString(),
        sourceType: row.source_type,
        sourceKey: row.source_key,
        title: row.title,
        chunkText: row.chunk_text,
        score,
        metadata: meta,
      });

      citations.push({
        materialId: row.source_key,
        courseId: meta.courseId ? String(meta.courseId) : 'academic',
        title: row.title,
        chunkIndex: idx,
        score,
        excerpt:
          row.chunk_text.length > 180
            ? `${row.chunk_text.slice(0, 180).trim()}...`
            : row.chunk_text,
      });
    }

    return {
      chunks,
      citations,
      mode: usedVector ? 'HYBRID_VECTOR_BM25' : 'LEXICAL_BM25',
    };
  }

  /**
   * Lên lịch đồng bộ tri thức RAG học vụ theo cơ chế debounce + tuần tự theo từng user
   */
  scheduleAcademicKnowledgeSync(
    userId: bigint,
    options: { force?: boolean; reason?: string; debounceMs?: number } = {}
  ) {
    const key = userId.toString();
    const delayMs = options.debounceMs ?? env.RAG_AUTO_SYNC_DEBOUNCE_MS;
    const reason = options.reason || 'academic_change';
    const force = Boolean(options.force);

    const existingTimer = this.pendingAcademicSyncTimers.get(key);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(() => {
      this.pendingAcademicSyncTimers.delete(key);
      void this.runSerializedAcademicSync(userId, force, reason);
    }, delayMs);
    timer.unref?.();

    this.pendingAcademicSyncTimers.set(key, timer);

    return {
      scheduled: true,
      userId: key,
      debounceMs: delayMs,
      reason,
    };
  }

  private async runSerializedAcademicSync(userId: bigint, force: boolean, reason: string) {
    const key = userId.toString();

    if (this.inFlightAcademicSyncUsers.has(key)) {
      const prev = this.rerunAcademicSyncUsers.get(key);
      this.rerunAcademicSyncUsers.set(key, {
        force: force || Boolean(prev?.force),
        reason,
      });
      return;
    }

    this.inFlightAcademicSyncUsers.add(key);

    try {
      const res = await this.syncAcademicKnowledge(userId, force);
      logger.info(
        `Auto-synced academic RAG for user=${key} (reason=${reason}): updated=${res.embeddedOrUpdatedCount}, skipped=${res.skippedUnchangedCount}, deleted=${res.deletedStaleCount}`
      );
    } catch (error) {
      logger.error(`Auto-sync academic RAG failed for user=${key} (reason=${reason}):`, error);
    } finally {
      this.inFlightAcademicSyncUsers.delete(key);
      const rerun = this.rerunAcademicSyncUsers.get(key);
      if (rerun) {
        this.rerunAcademicSyncUsers.delete(key);
        void this.runSerializedAcademicSync(userId, rerun.force, rerun.reason);
      }
    }
  }

  /**
   * Lập chỉ mục tài liệu môn học ở chế độ nền (fire-and-forget)
   */
  scheduleMaterialIndex(userId: bigint, materialId: bigint) {
    void this.indexMaterial(userId, materialId)
      .then((res) => {
        logger.info(
          `Auto-indexed material RAG for user=${userId.toString()}, material=${materialId.toString()}: chunks=${res.chunkCount}, reindexed=${res.reindexed}`
        );
      })
      .catch((error) => {
        logger.error(
          `Auto-index material RAG failed for user=${userId.toString()}, material=${materialId.toString()}:`,
          error
        );
      });
  }

  async deleteMaterialChunks(userId: bigint, materialId: bigint) {
    const result = await prisma.aiDocumentChunk.deleteMany({
      where: {
        user_id: userId,
        material_id: materialId,
      },
    });
    return { deletedCount: result.count };
  }

  async deleteCourseMaterialChunks(userId: bigint, courseId: bigint) {
    const result = await prisma.aiDocumentChunk.deleteMany({
      where: {
        user_id: userId,
        course_id: courseId,
      },
    });
    return { deletedCount: result.count };
  }

  cancelPendingAcademicSync(userId: bigint) {
    const key = userId.toString();
    const timer = this.pendingAcademicSyncTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      this.pendingAcademicSyncTimers.delete(key);
    }
    this.rerunAcademicSyncUsers.delete(key);
  }

  async deleteAllUserData(userId: bigint) {
    this.cancelPendingAcademicSync(userId);

    const [
      messagesResult,
      conversationsResult,
      docChunksResult,
      artifactsResult,
      proposalsResult,
      academicChunksResult,
    ] = await prisma.$transaction([
      prisma.aiMessage.deleteMany({ where: { user_id: userId } }),
      prisma.aiConversation.deleteMany({ where: { user_id: userId } }),
      prisma.aiDocumentChunk.deleteMany({ where: { user_id: userId } }),
      prisma.aiMaterialArtifact.deleteMany({ where: { user_id: userId } }),
      prisma.aiPlanProposal.deleteMany({ where: { user_id: userId } }),
      prisma.aiAcademicChunk.deleteMany({ where: { user_id: userId } }),
    ]);

    return {
      userId: userId.toString(),
      deletedConversations: conversationsResult.count,
      deletedMessages: messagesResult.count,
      deletedDocumentChunks: docChunksResult.count,
      deletedMaterialArtifacts: artifactsResult.count,
      deletedPlanProposals: proposalsResult.count,
      deletedAcademicChunks: academicChunksResult.count,
    };
  }

  clearScheduledSyncs() {
    for (const timer of this.pendingAcademicSyncTimers.values()) {
      clearTimeout(timer);
    }
    this.pendingAcademicSyncTimers.clear();
  }
}

export const ragService = new RagService();
