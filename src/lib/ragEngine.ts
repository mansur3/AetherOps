import type { CitationItem, DocumentChunk, UserRole } from '../types/platform';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were',
  'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can', 'could',
  'this', 'that', 'these', 'those', 'it', 'its', 'from', 'as', 'into', 'about', 'how', 'what', 'which', 'who', 'where',
]);

export function computeContentHash(text: string): string {
  // Deterministic 64-bit FNV-1a dual-lane hex digest (works identically in browser & Node)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const normalized = text.trim().replace(/\s+/g, ' ').toLowerCase();
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_\-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function chunkDocument(
  rawText: string,
  options: {
    documentId: string;
    knowledgeBaseId: string;
    documentTitle: string;
    sourceUrl?: string;
    chunkSize: number;
    chunkOverlap: number;
    classification: 'public' | 'internal' | 'confidential' | 'restricted';
    allowedRoles: UserRole[];
  }
): DocumentChunk[] {
  const safeSize = Math.max(120, Math.min(options.chunkSize, 4000));
  const safeOverlap = Math.max(0, Math.min(options.chunkOverlap, Math.floor(safeSize / 2)));
  const cleaned = rawText.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];

  const sections = cleaned.split(/\n(?=#{1,3}\s+)/);
  const chunks: DocumentChunk[] = [];
  let chunkIndex = 0;

  for (const section of sections) {
    const trimmed = section.trim();
    if (!trimmed) continue;
    const headerMatch = trimmed.match(/^#{1,3}\s+(.+)/);
    const sectionTitle = headerMatch ? headerMatch[1].trim().slice(0, 80) : `Section ${chunks.length + 1}`;
    const body = headerMatch ? trimmed.slice(headerMatch[0].length).trim() || trimmed : trimmed;

    let cursor = 0;
    while (cursor < body.length) {
      const end = Math.min(cursor + safeSize, body.length);
      let slice = body.slice(cursor, end);

      if (end < body.length) {
        const lastSpace = slice.lastIndexOf(' ');
        if (lastSpace > safeSize * 0.65) {
          slice = slice.slice(0, lastSpace);
        }
      }

      const finalText = slice.trim();
      if (finalText.length > 0) {
        chunkIndex += 1;
        chunks.push({
          id: `${options.documentId}-c${chunkIndex}`,
          documentId: options.documentId,
          knowledgeBaseId: options.knowledgeBaseId,
          documentTitle: options.documentTitle,
          sourceUrl: options.sourceUrl,
          sectionTitle,
          pageNumber: Math.max(1, Math.ceil(chunkIndex / 3)),
          content: finalText,
          contentHash: computeContentHash(finalText),
          classification: options.classification,
          allowedRoles: options.allowedRoles,
        });
      }

      if (end >= body.length) break;
      const step = Math.max(1, slice.length - safeOverlap);
      cursor += step;
    }
  }

  return chunks;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

export interface RetrievalOptions {
  knowledgeBaseId?: string;
  userRole: UserRole;
  topK?: number;
  minScore?: number;
  queryEmbedding?: number[];
}

export function hybridRetrieve(
  query: string,
  chunks: DocumentChunk[],
  options: RetrievalOptions
): { results: CitationItem[]; filteredByRoleCount: number } {
  const topK = options.topK ?? 5;
  const minScore = options.minScore ?? 0.08;
  const queryTokens = tokenizeText(query);

  let filteredByRoleCount = 0;
  const authorizedChunks = chunks.filter((chunk) => {
    if (options.knowledgeBaseId && options.knowledgeBaseId !== 'all' && chunk.knowledgeBaseId !== options.knowledgeBaseId) {
      return false;
    }
    const allowed =
      options.userRole === 'Super Administrator' ||
      chunk.classification === 'public' ||
      chunk.allowedRoles.includes(options.userRole);
    if (!allowed) filteredByRoleCount += 1;
    return allowed;
  });

  if (authorizedChunks.length === 0 || queryTokens.length === 0) {
    return { results: [], filteredByRoleCount };
  }

  // Document frequency map for BM25-style IDF weighting
  const docFreq = new Map<string, number>();
  const tokenizedDocs = authorizedChunks.map((chunk) => {
    const tokens = tokenizeText(`${chunk.documentTitle} ${chunk.sectionTitle} ${chunk.content}`);
    const unique = new Set(tokens);
    unique.forEach((t) => docFreq.set(t, (docFreq.get(t) ?? 0) + 1));
    return tokens;
  });

  const avgLen = tokenizedDocs.reduce((sum, d) => sum + d.length, 0) / Math.max(1, tokenizedDocs.length);
  const N = authorizedChunks.length;
  const k1 = 1.2;
  const b = 0.75;

  const scored: Array<{ chunk: DocumentChunk; score: number }> = [];

  for (let i = 0; i < authorizedChunks.length; i++) {
    const chunk = authorizedChunks[i];
    const docTokens = tokenizedDocs[i];
    const tf = new Map<string, number>();
    docTokens.forEach((t) => tf.set(t, (tf.get(t) ?? 0) + 1));

    let lexicalRaw = 0;
    for (const qt of queryTokens) {
      const freq = tf.get(qt) ?? 0;
      if (freq === 0) continue;
      const df = docFreq.get(qt) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const norm = (freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * docTokens.length) / Math.max(1, avgLen)));
      lexicalRaw += idf * norm;
    }

    const lexicalNorm = lexicalRaw / Math.max(1, queryTokens.length * 1.1);
    const titleLower = `${chunk.documentTitle} ${chunk.sectionTitle}`.toLowerCase();
    const titleBoost = queryTokens.some((qt) => titleLower.includes(qt)) ? 0.14 : 0;

    let combined = Math.min(1, lexicalNorm * 0.78 + titleBoost);

    if (options.queryEmbedding && chunk.embedding && options.queryEmbedding.length === chunk.embedding.length) {
      const vecSim = Math.max(0, cosineSimilarity(options.queryEmbedding, chunk.embedding));
      combined = Math.min(1, combined * 0.45 + vecSim * 0.55);
    }

    if (combined >= minScore) {
      scored.push({ chunk, score: Number(combined.toFixed(3)) });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  const seenHashes = new Set<string>();
  const results: CitationItem[] = [];
  for (const item of scored) {
    if (seenHashes.has(item.chunk.contentHash)) continue;
    seenHashes.add(item.chunk.contentHash);
    results.push({
      chunkId: item.chunk.id,
      documentTitle: item.chunk.documentTitle,
      sectionTitle: item.chunk.sectionTitle,
      pageNumber: item.chunk.pageNumber,
      score: item.score,
      excerpt: item.chunk.content.slice(0, 260) + (item.chunk.content.length > 260 ? '...' : ''),
      sourceType: 'knowledge_base',
    });
    if (results.length >= topK) break;
  }

  return { results, filteredByRoleCount };
}
