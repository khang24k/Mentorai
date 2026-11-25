import crypto from 'crypto';

export interface TextChunkResult {
  chunkIndex: number;
  chunkText: string;
  contextualText: string;
  tokenEstimate: number;
}

export function sanitizeText(input: string): string {
  return input
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function computeSha256(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function normalizeVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function tokenizeForSearch(input: string): string[] {
  const normalized = normalizeVietnamese(sanitizeText(input));
  return normalized
    .split(/[^a-z0-9_]+/g)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

/**
 * Chia văn bản theo ranh giới đoạn/câu giữ ngữ nghĩa và gắn header ngữ cảnh cho Contextual RAG.
 */
export function chunkMaterialText(
  rawText: string,
  options: {
    courseName?: string | null;
    materialTitle: string;
    chunkSizeTokens?: number;
    overlapTokens?: number;
  }
): TextChunkResult[] {
  const cleaned = sanitizeText(rawText);
  if (!cleaned) return [];

  const targetChars = Math.max(400, (options.chunkSizeTokens ?? 600) * 4);
  const overlapChars = Math.min(Math.floor(targetChars * 0.4), (options.overlapTokens ?? 120) * 4);

  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  // Nếu một đoạn quá dài, tách nhỏ tiếp theo dòng hoặc câu
  const atomicUnits: string[] = [];
  for (const para of paragraphs) {
    if (para.length <= targetChars) {
      atomicUnits.push(para);
      continue;
    }

    const lines = para.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (line.length <= targetChars) {
        atomicUnits.push(line);
      } else {
        const sentences = line.split(/(?<=[.!?])\s+/);
        let buf = '';
        for (const sent of sentences) {
          if (sent.length > targetChars) {
            if (buf) {
              atomicUnits.push(buf.trim());
              buf = '';
            }
            for (let i = 0; i < sent.length; i += targetChars) {
              atomicUnits.push(sent.slice(i, i + targetChars).trim());
            }
            continue;
          }
          if ((buf + ' ' + sent).trim().length > targetChars) {
            if (buf) atomicUnits.push(buf.trim());
            buf = sent;
          } else {
            buf = buf ? `${buf} ${sent}` : sent;
          }
        }
        if (buf.trim()) atomicUnits.push(buf.trim());
      }
    }
  }

  const rawChunks: string[] = [];
  let current = '';

  for (const unit of atomicUnits) {
    const candidate = current ? `${current}\n\n${unit}` : unit;
    if (candidate.length <= targetChars) {
      current = candidate;
    } else {
      if (current) {
        rawChunks.push(current);
      }
      const tail = current && overlapChars > 0 ? current.slice(-overlapChars).trim() : '';
      current = tail ? `${tail}\n\n${unit}` : unit;
      if (current.length > targetChars * 1.4) {
        current = unit;
      }
    }
  }
  if (current) {
    rawChunks.push(current);
  }

  const total = rawChunks.length;
  const headerBase = options.courseName
    ? `Môn học: ${options.courseName} | Tài liệu: ${options.materialTitle}`
    : `Tài liệu: ${options.materialTitle}`;

  return rawChunks.map((chunkText, index) => ({
    chunkIndex: index,
    chunkText,
    contextualText: `[${headerBase} | Phần ${index + 1}/${total}]\n${chunkText}`,
    tokenEstimate: estimateTokens(chunkText),
  }));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Tính điểm BM25 cho tìm kiếm từ khóa (Lexical Search)
 */
export function computeBm25Scores(
  query: string,
  documents: Array<{ id: string; text: string }>
): Map<string, number> {
  const scores = new Map<string, number>();
  const queryTerms = Array.from(new Set(tokenizeForSearch(query)));
  if (queryTerms.length === 0 || documents.length === 0) {
    return scores;
  }

  const tokenizedDocs = documents.map((doc) => ({
    id: doc.id,
    tokens: tokenizeForSearch(doc.text),
  }));

  const N = tokenizedDocs.length;
  const avgDl =
    tokenizedDocs.reduce((sum, d) => sum + d.tokens.length, 0) / Math.max(1, N);
  const k1 = 1.5;
  const b = 0.75;

  const docFreq = new Map<string, number>();
  for (const term of queryTerms) {
    let df = 0;
    for (const d of tokenizedDocs) {
      if (d.tokens.includes(term)) df++;
    }
    docFreq.set(term, df);
  }

  for (const doc of tokenizedDocs) {
    const tfMap = new Map<string, number>();
    for (const token of doc.tokens) {
      tfMap.set(token, (tfMap.get(token) || 0) + 1);
    }

    let score = 0;
    const dl = doc.tokens.length;
    for (const term of queryTerms) {
      const tf = tfMap.get(term) || 0;
      if (tf === 0) continue;
      const df = docFreq.get(term) || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const numerator = tf * (k1 + 1);
      const denominator = tf + k1 * (1 - b + (b * dl) / Math.max(1, avgDl));
      score += idf * (numerator / denominator);
    }

    if (score > 0) {
      scores.set(doc.id, score);
    }
  }

  return scores;
}

/**
 * Reciprocal Rank Fusion (RRF) hợp nhất nhiều bảng xếp hạng (Vector + BM25)
 */
export function reciprocalRankFusion(
  rankedLists: string[][],
  k = 60
): Map<string, number> {
  const fused = new Map<string, number>();
  for (const list of rankedLists) {
    list.forEach((id, index) => {
      const rank = index + 1;
      const contribution = 1 / (k + rank);
      fused.set(id, (fused.get(id) || 0) + contribution);
    });
  }
  return fused;
}
