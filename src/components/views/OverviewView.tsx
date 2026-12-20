import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Play, Plus, ShieldCheck } from 'lucide-react';
import type {
  AgentDefinition,
  ApprovalRequest,
  AuditEvent,
  ExecutionJob,
  KnowledgeBase,
  NavSectionId,
  ServerNode,
  UsageDailyPoint,
} from '../../types/platform';
import { MetricTile, SectionHeader, StatusText } from '../shared/UIPrimitives';
import { formatNumber, formatRelativeTime } from '../../lib/utils';

export function OverviewView({
  agents,
  servers,
  approvals,
  jobs,
  knowledgeBases,
  usageSeries,
  auditEvents,
  onNavigate,
  onDecideApproval,
}: {
  agents: AgentDefinition[];
  servers: ServerNode[];
  approvals: ApprovalRequest[];
  jobs: ExecutionJob[];
  knowledgeBases: KnowledgeBase[];
  usageSeries: UsageDailyPoint[];
  auditEvents: AuditEvent[];
  onNavigate: (id: NavSectionId) => void;
  onDecideApproval: (id: string, status: 'approved' | 'rejected') => void;
}) {
  const activeAgents = agents.filter((a) => a.status === 'active').length;
  const pendingApprovals = approvals.filter((a) => a.status === 'pending');
  const primaryVm = servers[0];
  const totalTokens7d = usageSeries.reduce((sum, p) => sum + p.tokens, 0);
  const totalCost7d = usageSeries.reduce((sum, p) => sum + p.costUsd, 0);
  const totalDocs = knowledgeBases.reduce((sum, kb) => sum + kb.documentCount, 0);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Platform Overview"
        description="Unified control plane for autonomous multi-agent orchestration, grounded RAG retrieval, attached Virtual OS execution nodes, and Power BI governance."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('agents')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 bg-white dark:bg-[#10151E] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New agent
            </button>
            <button
              type="button"
              onClick={() => onNavigate('chatbot')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              Open AI Chatbot
            </button>
          </>
        }
      />

      {/* 4-column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricTile
          label="Active Agents"
          value={activeAgents}
          hint={`${agents.length} total configured · ${knowledgeBases.length} KBs (${totalDocs} docs)`}
          onClick={() => onNavigate('agents')}
        />
        <MetricTile
          label="Pending Approvals"
          value={pendingApprovals.length}
          hint="High-risk operations awaiting human review"
          onClick={() => onNavigate('approvals')}
        />
        <MetricTile
          label={primaryVm ? `${primaryVm.name} Free RAM` : 'Execution Node RAM'}
          value={primaryVm ? `${primaryVm.preflight.ramAvailableMb} MB` : '0 MB'}
          hint={
            primaryVm
              ? `of ${primaryVm.preflight.ramTotalMb} MB · max ${primaryVm.maxConcurrentJobs} concurrent job`
              : 'No servers registered'
          }
          onClick={() => onNavigate('servers')}
        />
        <MetricTile
          label="7-Day Token Usage"
          value={formatNumber(totalTokens7d)}
          hint={`Estimated spend $${totalCost7d.toFixed(2)} USD · ${jobs.length} tracked jobs`}
          onClick={() => onNavigate('usage')}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                LLM Token Consumption
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily tokens processed across Gemini orchestration & RAG synthesis
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('usage')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              View usage
            </button>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={usageSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="tokenFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Area type="monotone" dataKey="tokens" stroke="#3B82F6" strokeWidth={2} fill="url(#tokenFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg">
          <div className="mb-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Execution & RAG Activity
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Completed VM jobs vs. knowledge retrievals
            </p>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={usageSeries} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0F172A',
                    border: '1px solid #334155',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="ragQueries" name="RAG Queries" fill="#3B82F6" radius={[3, 3, 0, 0]} />
                <Bar dataKey="jobs" name="VM Jobs" fill="#16A34A" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Attached Servers & Pending Approvals */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Attached Virtual OS Nodes
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('servers')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Manage servers
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800/80">
                  <th className="py-2.5 px-5 font-medium">Node</th>
                  <th className="py-2.5 px-3 font-medium">Isolation</th>
                  <th className="py-2.5 px-3 font-medium text-right">RAM Used</th>
                  <th className="py-2.5 px-5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {servers.map((srv) => {
                  const pct = Math.round((srv.ramUsedMb / srv.preflight.ramTotalMb) * 100);
                  return (
                    <tr key={srv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900 dark:text-slate-100 font-mono text-xs">
                          {srv.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {srv.preflight.osVersion} · {srv.preflight.cpuCores} vCPU
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {srv.preflight.isolationMode}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {srv.ramUsedMb}/{srv.preflight.ramTotalMb} MB ({pct}%)
                      </td>
                      <td className="py-3 px-5">
                        <StatusText status={srv.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pending Approval Queue
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('approvals')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Open queue
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {pendingApprovals.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-6 h-6 mx-auto mb-2 text-emerald-600 dark:text-emerald-400" />
              All high-impact operations have been reviewed.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {pendingApprovals.slice(0, 3).map((apr) => (
                <div key={apr.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {apr.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {apr.agentName} · {apr.riskLevel} risk · {formatRelativeTime(apr.requestedAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onDecideApproval(apr.id, 'rejected')}
                      className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => onDecideApproval(apr.id, 'approved')}
                      className="px-2.5 py-1.5 text-xs font-medium rounded text-white bg-blue-600 hover:bg-blue-700"
                    >
                      Approve
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Audit Events */}
      <div className="bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent Security & Activity Ledger
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('audit')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Full audit log
          </button>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
          {auditEvents.slice(0, 5).map((ev) => (
            <div key={ev.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-medium text-slate-900 dark:text-slate-100">{ev.actor}</span>
                <span className="text-slate-400 mx-1.5">·</span>
                <span className="font-mono text-slate-600 dark:text-slate-300">{ev.action}</span>
                <span className="text-slate-400 mx-1.5">·</span>
                <span className="text-slate-500 dark:text-slate-400">{ev.target}</span>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <StatusText status={ev.outcome} />
                <span className="font-mono text-slate-500 tabular-nums">{formatRelativeTime(ev.timestamp)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
