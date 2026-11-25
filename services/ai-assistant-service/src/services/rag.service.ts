import prisma from '../config/database';
import { env } from '../config/env';
import { AcademicMaterialContent, CitationSource } from '../types';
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

export class RagService {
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
      existingChunks.every((c) => Array.isArray(c.embedding_json) && (c.embedding_json as any[]).length > 0);

    // Nếu hash khớp và (đã có embedding hoặc OpenRouter chưa cấu hình), bỏ qua re-index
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
   * Hybrid Search: Vector Cosine Similarity + BM25 Lexical Search -> RRF Fusion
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

    // 1. Lexical Search (BM25)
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

    // 2. Semantic Vector Search (Cosine Similarity) nếu có embeddings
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

    // 3. Reciprocal Rank Fusion (RRF)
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
      // Fallback: lấy các chunk đầu tiên của tài liệu nếu query quá chung chung (VD: "tóm tắt giúp mình")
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
}

export const ragService = new RagService();
