import React, { useEffect, useRef, useState } from 'react';
import { authedFetch } from '../../lib/apiClient';
import {
  ChevronDown,
  ChevronRight,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Square,
  FileText,
} from 'lucide-react';
import type {
  AgentDefinition,
  ApprovalRequest,
  ChatMessage,
  ChatMode,
  ChatStepTrace,
  CitationItem,
  ConversationThread,
  DocumentChunk,
  KnowledgeBase,
  ServerNode,
  UserRole,
} from '../../types/platform';
import { SafeMarkdown, StatusText } from '../shared/UIPrimitives';
import { cn, formatRelativeTime, makeId } from '../../lib/utils';

const CHAT_MODES: Array<{ id: ChatMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'chat', label: 'Chat' },
  { id: 'rag', label: 'RAG' },
  { id: 'single-agent', label: 'Single-Agent' },
  { id: 'multi-agent', label: 'Multi-Agent' },
  { id: 'code', label: 'Code Exec' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'powerbi', label: 'Power BI' },
];

export function ChatbotView({
  conversations,
  onUpdateConversations,
  agents,
  knowledgeBases,
  chunks,
  servers,
  approvals,
  userRole,
  onCreateApproval,
  onDecideApproval,
  onLogAudit,
  presetAgentId,
}: {
  conversations: ConversationThread[];
  onUpdateConversations: React.Dispatch<React.SetStateAction<ConversationThread[]>>;
  agents: AgentDefinition[];
  knowledgeBases: KnowledgeBase[];
  chunks: DocumentChunk[];
  servers: ServerNode[];
  approvals: ApprovalRequest[];
  userRole: UserRole;
  onCreateApproval: (apr: ApprovalRequest) => void;
  onDecideApproval: (id: string, status: 'approved' | 'rejected') => void;
  onLogAudit: (category: 'agent' | 'security' | 'rag', action: string, target: string, severity: 'info' | 'warning' | 'high' | 'critical', details: string) => void;
  presetAgentId?: string | null;
}) {
  const [activeId, setActiveId] = useState<string>(conversations[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [input, setInput] = useState('');
  const [attachedFileNote, setAttachedFileNote] = useState<{ name: string; content: string } | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeThread = conversations.find((c) => c.id === activeId) || conversations[0];

  useEffect(() => {
    if (presetAgentId && activeThread) {
      onUpdateConversations((prev) =>
        prev.map((c) => (c.id === activeThread.id ? { ...c, agentId: presetAgentId, mode: 'single-agent' } : c))
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetAgentId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, isStreaming]);

  const filteredConversations = conversations.filter((c) =>
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleNewConversation = () => {
    const id = makeId('conv');
    const thread: ConversationThread = {
      id,
      title: 'New orchestration session',
      mode: 'auto',
      agentId: agents[0]?.id || 'agent-supervisor',
      modelId: 'gemini-helium',
      knowledgeBaseId: 'all',
      serverId: servers[0]?.id || 'srv-ops-vm-01',
      updatedAt: new Date().toISOString(),
      messages: [],
    };
    onUpdateConversations((prev) => [thread, ...prev]);
    setActiveId(id);
  };

  const updateThreadField = <K extends keyof ConversationThread>(key: K, value: ConversationThread[K]) => {
    if (!activeThread) return;
    onUpdateConversations((prev) =>
      prev.map((c) => (c.id === activeThread.id ? { ...c, [key]: value, updatedAt: new Date().toISOString() } : c))
    );
  };

  const handleFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result.slice(0, 6000) : '';
      setAttachedFileNote({ name: file.name, content: text });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  const sendPrompt = async (promptOverride?: string) => {
    if (!activeThread || isStreaming) return;
    const rawPrompt = (promptOverride ?? input).trim();
    if (!rawPrompt) return;

    const fullUserText = attachedFileNote
      ? `${rawPrompt}\n\n[Attached File: ${attachedFileNote.name}]\n\`\`\`\n${attachedFileNote.content.slice(0, 2500)}\n\`\`\``
      : rawPrompt;

    const userMsg: ChatMessage = {
      id: makeId('msg-u'),
      role: 'user',
      content: fullUserText,
      timestamp: new Date().toISOString(),
      mode: activeThread.mode,
    };

    const assistantId = makeId('msg-a');
    const selectedAgent = agents.find((a) => a.id === activeThread.agentId) || agents[0];
    const selectedServer = servers.find((s) => s.id === activeThread.serverId) || servers[0];

    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      mode: activeThread.mode,
      agentName: selectedAgent?.name || 'Supervisor Agent',
      modelId: activeThread.modelId,
      status: 'planning',
      steps: [],
      citations: [],
    };

    const isFirstMessage = activeThread.messages.length === 0;
    const historyPayload = activeThread.messages.slice(-6).map((m) => ({
      role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
      content: m.content.slice(0, 2500),
    }));

    onUpdateConversations((prev) =>
      prev.map((c) =>
        c.id === activeThread.id
          ? {
              ...c,
              title: isFirstMessage ? rawPrompt.slice(0, 56) : c.title,
              updatedAt: new Date().toISOString(),
              messages: [...c.messages, userMsg, placeholderAssistant],
            }
          : c
      )
    );

    if (!promptOverride) {
      setInput('');
      setAttachedFileNote(null);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    try {
      const response = await authedFetch('/api/v1/orchestrator/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: fullUserText,
          mode: activeThread.mode,
          modelId: activeThread.modelId,
          agentName: selectedAgent?.name || 'Supervisor Agent',
          agentInstructions: selectedAgent?.systemInstructions,
          knowledgeBaseId: activeThread.knowledgeBaseId,
          userRole,
          history: historyPayload,
          chunks: chunks.slice(0, 120).map((ch) => ({
            id: ch.id,
            documentId: ch.documentId,
            knowledgeBaseId: ch.knowledgeBaseId,
            documentTitle: ch.documentTitle,
            sectionTitle: ch.sectionTitle,
            pageNumber: ch.pageNumber,
            content: ch.content,
            contentHash: ch.contentHash,
            classification: ch.classification,
            allowedRoles: ch.allowedRoles,
          })),
          serverName: selectedServer?.name || 'ops-vm-01',
          serverRamAvailableMb: selectedServer?.preflight.ramAvailableMb ?? 556,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`Orchestrator request failed (${response.status}).`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const chunk of events) {
          const lines = chunk.split('\n');
          const eventLine = lines.find((l) => l.startsWith('event:'));
          const dataLine = lines.find((l) => l.startsWith('data:'));
          if (!eventLine || !dataLine) continue;

          const eventName = eventLine.slice(6).trim();
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(dataLine.slice(5).trim());
          } catch {
            continue;
          }

          if (eventName === 'meta') {
            const steps = (payload.steps as ChatStepTrace[]) || [];
            const citations = (payload.citations as CitationItem[]) || [];
            onUpdateConversations((prev) =>
              prev.map((c) =>
                c.id === activeThread.id
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId
                          ? {
                              ...m,
                              mode: (payload.mode as ChatMode) || m.mode,
                              modelId: (payload.modelId as string) || m.modelId,
                              status: 'running',
                              steps,
                              citations,
                              promptInjectionFlag: Boolean(payload.promptInjectionFlag),
                              sourceAttribution: payload.sourceAttribution as ChatMessage['sourceAttribution'],
                            }
                          : m
                      ),
                    }
                  : c
              )
            );
            setExpandedSteps((prev) => ({ ...prev, [assistantId]: true }));
            if (payload.promptInjectionFlag) {
              onLogAudit('security', 'prompt.injection_flagged', activeThread.id, 'high', 'Potential prompt injection pattern neutralized before model invocation.');
            }
          } else if (eventName === 'approval_required') {
            const aprId = makeId('apr');
            const newApr: ApprovalRequest = {
              id: aprId,
              agentName: selectedAgent?.name || 'Supervisor Agent',
              title: String(payload.title || 'Approve sensitive operation'),
              operationType: 'command_execution',
              riskLevel: (payload.riskLevel as ApprovalRequest['riskLevel']) || 'high',
              targetResource: String(payload.targetResource || selectedServer?.name || 'ops-vm-01'),
              proposedCommand: String(payload.command || ''),
              policyReason: Array.isArray(payload.reasons) ? payload.reasons.join(' ') : 'Flagged by execution gateway.',
              requestedBy: selectedAgent?.name || 'Supervisor Agent',
              requestedAt: new Date().toISOString(),
              status: payload.allowed === false ? 'cancelled' : 'pending',
            };
            onCreateApproval(newApr);
            onUpdateConversations((prev) =>
              prev.map((c) =>
                c.id === activeThread.id
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId
                          ? {
                              ...m,
                              approvalId: aprId,
                              status: payload.allowed === false ? 'failed' : 'waiting_for_approval',
                            }
                          : m
                      ),
                    }
                  : c
              )
            );
          } else if (eventName === 'delta') {
            const deltaText = String(payload.text || '');
            onUpdateConversations((prev) =>
              prev.map((c) =>
                c.id === activeThread.id
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId ? { ...m, content: m.content + deltaText } : m
                      ),
                    }
                  : c
              )
            );
          } else if (eventName === 'done') {
            const doneSteps = (payload.steps as ChatStepTrace[]) || [];
            onUpdateConversations((prev) =>
              prev.map((c) =>
                c.id === activeThread.id
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId
                          ? {
                              ...m,
                              status: m.status === 'waiting_for_approval' ? 'waiting_for_approval' : 'completed',
                              steps: doneSteps.length ? doneSteps : m.steps,
                            }
                          : m
                      ),
                    }
                  : c
              )
            );
            onLogAudit('agent', 'orchestrator.completed', activeThread.id, 'info', `Completed ${activeThread.mode} response using ${activeThread.modelId}.`);
          } else if (eventName === 'error') {
            const errMsg = String(payload.message || 'Unknown error');
            onUpdateConversations((prev) =>
              prev.map((c) =>
                c.id === activeThread.id
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantId ? { ...m, status: 'failed', error: errMsg } : m
                      ),
                    }
                  : c
              )
            );
          }
        }
      }
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      onUpdateConversations((prev) =>
        prev.map((c) =>
          c.id === activeThread.id
            ? {
                ...c,
                messages: c.messages.map((m) =>
                  m.id === assistantId
                    ? {
                        ...m,
                        status: isAbort ? 'cancelled' : 'failed',
                        error: isAbort ? 'Execution stopped by user.' : err instanceof Error ? err.message : 'Network error.',
                      }
                    : m
                ),
              }
            : c
        )
      );
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const regenerateLast = () => {
    if (!activeThread || isStreaming) return;
    const lastUser = [...activeThread.messages].reverse().find((m) => m.role === 'user');
    if (lastUser) void sendPrompt(lastUser.content);
  };

  if (!activeThread) return null;

  return (
    <div className="h-[calc(100vh-7.5rem)] min-h-[540px] flex border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden bg-white dark:bg-[#10151E]">
      {/* Conversation List Pane */}
      <div className="hidden md:flex flex-col w-64 border-r border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0D1117] shrink-0">
        <div className="p-3 border-b border-slate-200 dark:border-slate-800/80 space-y-2.5">
          <button
            type="button"
            onClick={handleNewConversation}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New conversation
          </button>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              aria-label="Search conversations"
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10151E] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredConversations.map((conv) => (
            <button
              key={conv.id}
              type="button"
              onClick={() => setActiveId(conv.id)}
              className={cn(
                'w-full text-left px-3 py-2.5 rounded-md transition-colors',
                conv.id === activeThread.id
                  ? 'bg-blue-50 dark:bg-blue-500/12 text-blue-900 dark:text-blue-200'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
              )}
            >
              <div className="text-xs font-medium truncate">{conv.title}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {conv.mode} · {formatRelativeTime(conv.updatedAt)}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Chat Pane */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#10151E]">
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-900 rounded-md overflow-x-auto max-w-full">
            {CHAT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => updateThreadField('mode', m.id)}
                className={cn(
                  'px-2.5 py-1 text-[11px] font-medium rounded whitespace-nowrap shrink-0 transition-colors',
                  activeThread.mode === m.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Select agent"
              value={activeThread.agentId}
              onChange={(e) => updateThreadField('agentId', e.target.value)}
              className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-slate-800 dark:text-slate-200"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Select model"
              value={activeThread.modelId}
              onChange={(e) => updateThreadField('modelId', e.target.value)}
              className="text-xs font-mono px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-slate-800 dark:text-slate-200"
            >
              <option value="gemini-helium">gemini-helium</option>
              <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
            </select>

            <select
              aria-label="Select knowledge base"
              value={activeThread.knowledgeBaseId}
              onChange={(e) => updateThreadField('knowledgeBaseId', e.target.value)}
              className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-slate-800 dark:text-slate-200"
            >
              <option value="all">All KBs</option>
              {knowledgeBases.map((kb) => (
                <option key={kb.id} value={kb.id}>
                  {kb.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Select execution server"
              value={activeThread.serverId}
              onChange={(e) => updateThreadField('serverId', e.target.value)}
              className="text-xs font-mono px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-slate-800 dark:text-slate-200"
            >
              {servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.preflight.ramTotalMb}MB)
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 lg:px-6 py-5 space-y-6">
          {activeThread.messages.length === 0 ? (
            <div className="max-w-2xl mx-auto py-12 text-center">
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                Multi-Agent Orchestrator Ready
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
                Route requests across specialist agents, query RBAC-filtered RAG knowledge bases with verifiable citations, validate Linux VM commands, or draft Power BI DAX measures.
              </p>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {[
                  'Summarize the 1 GB Linux VM RAM headroom rules from our runbook.',
                  'Write a DAX measure for YoY Net Revenue Retention excluding refunds.',
                  'Plan a safe chunked Python CSV audit script for ops-vm-01.',
                  'Check if running DELETE FROM staging_orders requires approval.',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => void sendPrompt(sample)}
                    className="p-3 text-xs text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-md hover:border-blue-500/60 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors text-left"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            activeThread.messages.map((msg) => {
              const linkedApproval = msg.approvalId
                ? approvals.find((a) => a.id === msg.approvalId)
                : undefined;
              const isExpanded = expandedSteps[msg.id];

              return (
                <div
                  key={msg.id}
                  className={cn(
                    'max-w-3xl',
                    msg.role === 'user' ? 'ml-auto' : 'mr-auto w-full'
                  )}
                >
                  {msg.role === 'user' ? (
                    <div className="bg-blue-600 text-white rounded-lg px-4 py-3 text-sm whitespace-pre-wrap break-words">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {msg.agentName || 'Supervisor Agent'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{msg.modelId || 'gemini-helium'}</span>
                        {msg.sourceAttribution && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {msg.sourceAttribution === 'retrieved_documents'
                                ? 'Grounded in KB'
                                : msg.sourceAttribution === 'hybrid_rag_llm'
                                ? 'KB + LLM'
                                : 'General LLM knowledge'}
                            </span>
                          </>
                        )}
                        {msg.status && (
                          <>
                            <span aria-hidden="true">·</span>
                            <StatusText status={msg.status} />
                          </>
                        )}
                      </div>

                      {msg.promptInjectionFlag && (
                        <div className="flex items-start gap-2 p-3 rounded-md border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-300">
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            Prompt-injection guard triggered. Override tags or credential-extraction instructions were neutralized prior to model execution.
                          </span>
                        </div>
                      )}

                      {msg.steps && msg.steps.length > 0 && (
                        <div className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSteps((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                            }
                            className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0D1117] hover:bg-slate-100 dark:hover:bg-slate-800/50"
                          >
                            <span>Execution activity ({msg.steps.length} steps)</span>
                            {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          </button>
                          {isExpanded && (
                            <div className="divide-y divide-slate-100 dark:divide-slate-800/70 bg-white dark:bg-[#10151E]">
                              {msg.steps.map((st) => (
                                <div key={st.id} className="px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                                  <div>
                                    <span className="font-medium text-slate-800 dark:text-slate-200">{st.agentName}</span>
                                    <span className="text-slate-400 mx-1.5">·</span>
                                    <span className="text-slate-600 dark:text-slate-400">{st.action}: {st.summary}</span>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <StatusText status={st.status} />
                                    {st.durationMs > 0 && (
                                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                        {st.durationMs}ms
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {linkedApproval && (
                        <div className="p-4 border border-amber-300 dark:border-amber-800/80 bg-amber-50/50 dark:bg-amber-950/20 rounded-md space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              Human Approval Required: {linkedApproval.title}
                            </div>
                            <StatusText status={linkedApproval.status} />
                          </div>
                          <pre className="text-xs font-mono p-2.5 rounded bg-slate-950 text-slate-200 overflow-x-auto">
                            {linkedApproval.proposedCommand}
                          </pre>
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            {linkedApproval.policyReason}
                          </p>
                          {linkedApproval.status === 'pending' && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => onDecideApproval(linkedApproval.id, 'rejected')}
                                className="px-3 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                Reject operation
                              </button>
                              <button
                                type="button"
                                onClick={() => onDecideApproval(linkedApproval.id, 'approved')}
                                className="px-3 py-1.5 text-xs font-medium rounded text-white bg-blue-600 hover:bg-blue-700"
                              >
                                Approve operation
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {msg.error && (
                        <div className="p-3 rounded-md border border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                          {msg.error}
                        </div>
                      )}

                      {msg.content && (
                        <div className="border border-slate-200 dark:border-slate-800/80 rounded-lg px-4 py-3.5 bg-slate-50/40 dark:bg-[#0D1117]/70">
                          <SafeMarkdown content={msg.content} />
                        </div>
                      )}

                      {msg.citations && msg.citations.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Verified source citations
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {msg.citations.map((cit, i) => (
                              <div
                                key={cit.chunkId}
                                className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10151E] text-xs"
                              >
                                <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                                  <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                  <span className="truncate">[{i + 1}] {cit.documentTitle}</span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                  {cit.sectionTitle} · p.{cit.pageNumber} · score {cit.score}
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                                  {cit.excerpt}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#10151E]">
          {attachedFileNote && (
            <div className="mb-2 flex items-center justify-between px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
              <span className="font-mono truncate">Attached: {attachedFileNote.name}</span>
              <button
                type="button"
                onClick={() => setAttachedFileNote(null)}
                className="text-slate-500 hover:text-red-600 ml-2"
              >
                Remove
              </button>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt();
            }}
            className="flex items-end gap-2"
          >
            <label className="p-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0" title="Attach text, CSV, Markdown, or JSON file">
              <Paperclip className="w-4 h-4" />
              <input
                type="file"
                accept=".txt,.md,.csv,.json,.sql,.py,.log"
                className="sr-only"
                onChange={handleFileAttach}
              />
            </label>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendPrompt();
                }
              }}
              rows={2}
              placeholder="Message the orchestrator (Enter to send, Shift+Enter for newline)..."
              aria-label="Chat message"
              className="flex-1 resize-none rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={regenerateLast}
              disabled={isStreaming || activeThread.messages.length === 0}
              aria-label="Regenerate last response"
              title="Regenerate last response"
              className="p-2.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            {isStreaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md text-xs font-medium text-white bg-red-600 hover:bg-red-700 shrink-0"
              >
                <Square className="w-3.5 h-3.5" />
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
