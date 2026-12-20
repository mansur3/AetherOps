import { useState } from 'react';
import { FileText, Plus, RefreshCw, Search, ShieldAlert, Trash2, Upload } from 'lucide-react';
import type {
  CitationItem,
  DataSourceConnector,
  DocumentChunk,
  KnowledgeBase,
  KnowledgeDocument,
  UserRole,
} from '../../types/platform';
import { chunkDocument, computeContentHash, hybridRetrieve } from '../../lib/ragEngine';
import { detectPromptInjection } from '../../lib/securityPolicy';
import { SectionHeader, StatusText } from '../shared/UIPrimitives';
import { formatBytes, formatRelativeTime, makeId } from '../../lib/utils';

const ALL_ROLES: UserRole[] = [
  'Super Administrator',
  'Organisation Administrator',
  'Developer',
  'Data Analyst',
  'Agent Operator',
  'Read-only User',
];

export function KnowledgeView({
  mode,
  knowledgeBases,
  documents,
  chunks,
  dataSources,
  onCreateKB,
  onAddDocument,
  onDeleteDocument,
  onToggleSource,
}: {
  mode: 'knowledge' | 'sources' | 'rag-playground';
  knowledgeBases: KnowledgeBase[];
  documents: KnowledgeDocument[];
  chunks: DocumentChunk[];
  dataSources: DataSourceConnector[];
  onCreateKB: (kb: KnowledgeBase) => void;
  onAddDocument: (doc: KnowledgeDocument, newChunks: DocumentChunk[]) => void;
  onDeleteDocument: (docId: string) => void;
  onToggleSource: (id: string) => void;
}) {
  // KB Creation state
  const [kbName, setKbName] = useState('');
  const [kbClass, setKbClass] = useState<KnowledgeBase['classification']>('internal');
  const [kbChunkSize, setKbChunkSize] = useState(420);

  // Document Ingestion state
  const [selectedKbId, setSelectedKbId] = useState(knowledgeBases[0]?.id || 'kb-arch');
  const [docTitle, setDocTitle] = useState('');
  const [docBody, setDocBody] = useState('');
  const [docClass, setDocClass] = useState<KnowledgeDocument['classification']>('internal');
  const [ingestMessage, setIngestMessage] = useState<string | null>(null);

  // RAG Playground state
  const [query, setQuery] = useState('How much RAM headroom is reserved on the 1 GB Linux VM?');
  const [pgKbId, setPgKbId] = useState('all');
  const [pgRole, setPgRole] = useState<UserRole>('Developer');
  const [pgThreshold, setPgThreshold] = useState(0.08);
  const [pgResults, setPgResults] = useState<{ results: CitationItem[]; filteredByRoleCount: number } | null>(null);

  const handleIngest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docBody.trim()) return;
    const kb = knowledgeBases.find((k) => k.id === selectedKbId) || knowledgeBases[0];
    const hash = computeContentHash(docBody);
    const duplicate = documents.find((d) => d.knowledgeBaseId === kb.id && d.contentHash === hash);
    if (duplicate) {
      setIngestMessage(`Duplicate detected (hash ${hash}): identical content already indexed as "${duplicate.title}".`);
      return;
    }

    const injection = detectPromptInjection(docBody);
    const docId = makeId('doc');
    const allowedRoles =
      docClass === 'restricted'
        ? (['Super Administrator'] as UserRole[])
        : docClass === 'confidential'
        ? (['Super Administrator', 'Organisation Administrator', 'Developer'] as UserRole[])
        : ALL_ROLES;

    const newChunks = chunkDocument(injection.sanitizedText, {
      documentId: docId,
      knowledgeBaseId: kb.id,
      documentTitle: docTitle.trim(),
      sourceUrl: `upload://${docTitle.trim().toLowerCase().replace(/\s+/g, '_')}.md`,
      chunkSize: kb.chunkSize,
      chunkOverlap: kb.chunkOverlap,
      classification: docClass,
      allowedRoles,
    });

    const newDoc: KnowledgeDocument = {
      id: docId,
      knowledgeBaseId: kb.id,
      title: docTitle.trim(),
      fileType: 'md',
      source: 'Direct upload',
      version: 1,
      contentHash: hash,
      sizeBytes: docBody.length,
      chunkCount: newChunks.length,
      classification: docClass,
      allowedRoles,
      uploadedBy: 'Mansur Dewan',
      uploadedAt: new Date().toISOString(),
      status: injection.flagged ? 'flagged_injection' : 'indexed',
      injectionWarnings: injection.matches,
    };

    onAddDocument(newDoc, newChunks);
    setIngestMessage(
      injection.flagged
        ? `Ingested "${docTitle}" (${newChunks.length} chunks) with prompt-injection warning (${injection.matches.join(', ')}). Content sanitized.`
        : `Indexed "${docTitle}" into ${kb.name} (${newChunks.length} chunks, hash ${hash}).`
    );
    setDocTitle('');
    setDocBody('');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDocTitle(file.name);
        setDocBody(reader.result.slice(0, 20000));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const runPlaygroundSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    const res = hybridRetrieve(query, chunks, {
      knowledgeBaseId: pgKbId,
      userRole: pgRole,
      topK: 5,
      minScore: pgThreshold,
    });
    setPgResults(res);
  };

  if (mode === 'sources') {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Data Sources"
          description="External source connector framework enforcing domain allowlists, rate limits, robots.txt compliance, provenance tracking, and scheduled incremental sync."
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {dataSources.map((src) => (
            <div
              key={src.id}
              className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {src.name}
                  </h3>
                  <div className="font-mono text-[11px] text-slate-500 mt-0.5 break-all">
                    {src.endpoint}
                  </div>
                </div>
                <StatusText status={src.status} />
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <span>Type: {src.type}</span>
                <span>Schedule: {src.schedule}</span>
                <span>Rate limit: {src.rateLimitRpm}/min</span>
                <span>robots.txt: {src.respectRobotsTxt ? 'Enforced' : 'N/A'}</span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/70 text-xs">
                <span className="text-slate-500 tabular-nums">
                  {src.recordsSynced} synced · {formatRelativeTime(src.lastSyncAt)}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleSource(src.id)}
                  className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                >
                  <RefreshCw className="w-3 h-3" />
                  {src.status === 'paused' ? 'Resume' : 'Pause'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (mode === 'rag-playground') {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="RAG Playground"
          description="Test hybrid BM25 + semantic retrieval, document-level RBAC permission filtering, similarity thresholds, and exact citation provenance."
        />

        <form
          onSubmit={runPlaygroundSearch}
          className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-4"
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask a knowledge base question..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap"
            >
              Run retrieval
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-slate-500 mb-1">Knowledge base</label>
              <select
                value={pgKbId}
                onChange={(e) => setPgKbId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
              >
                <option value="all">All knowledge bases</option>
                {knowledgeBases.map((kb) => (
                  <option key={kb.id} value={kb.id}>{kb.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1">Simulate caller role (RBAC check)</label>
              <select
                value={pgRole}
                onChange={(e) => setPgRole(e.target.value as UserRole)}
                className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-500 mb-1 tabular-nums">
                Min similarity threshold: {pgThreshold.toFixed(2)}
              </label>
              <input
                type="range"
                min={0.02}
                max={0.6}
                step={0.02}
                value={pgThreshold}
                onChange={(e) => setPgThreshold(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          </div>
        </form>

        {pgResults && (
          <div className="space-y-3">
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Returned <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{pgResults.results.length}</strong> cited chunks
              {pgResults.filteredByRoleCount > 0 && (
                <span className="ml-2 text-amber-700 dark:text-amber-400">
                  · {pgResults.filteredByRoleCount} chunks withheld by document-level RBAC for role '{pgRole}'
                </span>
              )}
            </div>
            {pgResults.results.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                No authorized chunks met the similarity threshold for this role and query.
              </div>
            ) : (
              pgResults.results.map((cit, i) => (
                <div
                  key={cit.chunkId}
                  className="p-4 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>[{i + 1}] {cit.documentTitle}</span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-blue-600 dark:text-blue-400">
                      score {cit.score}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {cit.sectionTitle} · page {cit.pageNumber} · chunk {cit.chunkId}
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed pt-1">
                    {cit.excerpt}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  // Knowledge Bases mode
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Knowledge Bases"
        description="Ingest, deduplicate, scan for prompt injection, chunk, and index enterprise documents with document-level access control."
      />

      {/* KB Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {knowledgeBases.map((kb) => (
          <div
            key={kb.id}
            className="p-4 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {kb.name}
              </h3>
              <StatusText status={kb.status} />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{kb.description}</p>
            <div className="text-[11px] text-slate-500 tabular-nums pt-1 border-t border-slate-100 dark:border-slate-800/70">
              {kb.documentCount} docs · {kb.chunkCount} chunks · {kb.classification}
            </div>
          </div>
        ))}
      </div>

      {/* Create KB + Ingest Document */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!kbName.trim()) return;
            onCreateKB({
              id: makeId('kb'),
              name: kbName.trim(),
              workspace: 'Core Operations',
              description: 'Custom workspace RAG knowledge base.',
              chunkSize: kbChunkSize,
              chunkOverlap: Math.round(kbChunkSize * 0.15),
              chunkingStrategy: 'recursive',
              classification: kbClass,
              allowedRoles: ALL_ROLES,
              documentCount: 0,
              chunkCount: 0,
              embeddingModel: 'gemini-embedding-2',
              lastIndexedAt: new Date().toISOString(),
              status: 'active',
            });
            setKbName('');
          }}
          className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-3"
        >
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Create Knowledge Base
          </h2>
          <input
            required
            value={kbName}
            onChange={(e) => setKbName(e.target.value)}
            placeholder="Engineering RFCs"
            className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={kbClass}
              onChange={(e) => setKbClass(e.target.value as KnowledgeBase['classification'])}
              className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
            >
              <option value="public">public</option>
              <option value="internal">internal</option>
              <option value="confidential">confidential</option>
              <option value="restricted">restricted</option>
            </select>
            <input
              type="number"
              min={160}
              max={2000}
              value={kbChunkSize}
              onChange={(e) => setKbChunkSize(Number(e.target.value))}
              aria-label="Chunk size"
              className="px-2.5 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            Create KB
          </button>
        </form>

        <form
          onSubmit={handleIngest}
          className="xl:col-span-2 p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Ingest Document (deduplicated & injection-scanned)
            </h2>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 cursor-pointer hover:underline">
              <Upload className="w-3.5 h-3.5" />
              Upload file
              <input
                type="file"
                accept=".txt,.md,.csv,.json,.html,.xml"
                className="sr-only"
                onChange={handleFileUpload}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <select
              value={selectedKbId}
              onChange={(e) => setSelectedKbId(e.target.value)}
              className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
            >
              {knowledgeBases.map((kb) => (
                <option key={kb.id} value={kb.id}>{kb.name}</option>
              ))}
            </select>
            <input
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Document title"
              className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
            />
            <select
              value={docClass}
              onChange={(e) => setDocClass(e.target.value as KnowledgeDocument['classification'])}
              className="px-2.5 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
            >
              <option value="public">public (all roles)</option>
              <option value="internal">internal (all roles)</option>
              <option value="confidential">confidential (dev/admin)</option>
              <option value="restricted">restricted (super admin)</option>
            </select>
          </div>
          <textarea
            required
            rows={3}
            value={docBody}
            onChange={(e) => setDocBody(e.target.value)}
            placeholder="Paste Markdown or plain text content here..."
            className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-slate-600 dark:text-slate-400">{ingestMessage}</div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap"
            >
              Chunk & index
            </button>
          </div>
        </form>
      </div>

      {/* Document Registry Table */}
      <div className="bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800/80">
                <th className="py-3 px-4 font-medium">Document</th>
                <th className="py-3 px-3 font-medium">Classification</th>
                <th className="py-3 px-3 font-medium text-right">Chunks</th>
                <th className="py-3 px-3 font-medium text-right">Size</th>
                <th className="py-3 px-3 font-medium">Hash</th>
                <th className="py-3 px-3 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {documents.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{doc.title}</div>
                    {doc.injectionWarnings.length > 0 && (
                      <div className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        <ShieldAlert className="w-3 h-3" />
                        Sanitized: {doc.injectionWarnings.join(', ')}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{doc.classification}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{doc.chunkCount}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{formatBytes(doc.sizeBytes)}</td>
                  <td className="py-3 px-3 font-mono text-slate-500">{doc.contentHash.slice(0, 10)}</td>
                  <td className="py-3 px-3"><StatusText status={doc.status} /></td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteDocument(doc.id)}
                      aria-label={`Delete ${doc.title}`}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
