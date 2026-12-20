import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, Plus, Search, ShieldCheck } from 'lucide-react';
import type {
  ApprovalRequest,
  AuditEvent,
  LLMProvider,
  UsageDailyPoint,
  UserRole,
  WorkspaceUser,
} from '../../types/platform';
import { SectionHeader, StatusText } from '../shared/UIPrimitives';
import { cn, formatNumber, formatRelativeTime, makeId } from '../../lib/utils';

const ROLES: UserRole[] = [
  'Super Administrator',
  'Organisation Administrator',
  'Developer',
  'Data Analyst',
  'Agent Operator',
  'Read-only User',
];

export function GovernanceView({
  mode,
  approvals,
  auditEvents,
  usageSeries,
  providers,
  users,
  onDecideApproval,
  onInviteUser,
  onUpdateUserRole,
}: {
  mode: 'approvals' | 'audit' | 'usage' | 'users' | 'settings';
  approvals: ApprovalRequest[];
  auditEvents: AuditEvent[];
  usageSeries: UsageDailyPoint[];
  providers: LLMProvider[];
  users: WorkspaceUser[];
  onDecideApproval: (id: string, status: 'approved' | 'rejected') => void;
  onInviteUser: (u: WorkspaceUser) => void;
  onUpdateUserRole: (id: string, role: UserRole) => void;
}) {
  const [aprFilter, setAprFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditSeverity, setAuditSeverity] = useState('all');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('Data Analyst');
  const [health, setHealth] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    if (mode !== 'settings') return;
    fetch('/api/v1/health')
      .then((r) => r.json())
      .then((d) => setHealth(d.integrations || null))
      .catch(() => setHealth(null));
  }, [mode]);

  if (mode === 'approvals') {
    const visible = approvals.filter((a) => aprFilter === 'all' || a.status === aprFilter);
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Approval Centre"
          description="Human-in-the-loop governance queue for file deletions, system packages, SQL writes, outbound egress, and manual Power BI refreshes. Agents cannot approve their own operations."
        />
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-md w-fit">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setAprFilter(f)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded capitalize',
                aprFilter === f
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {visible.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg text-sm text-slate-500">
              <ShieldCheck className="w-6 h-6 mx-auto mb-2 text-emerald-600" />
              No approval requests match this filter.
            </div>
          ) : (
            visible.map((apr) => (
              <div
                key={apr.id}
                className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {apr.title}
                    </h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {apr.id} · {apr.requestedBy} · {apr.targetResource} · {apr.riskLevel} risk · {formatRelativeTime(apr.requestedAt)}
                    </div>
                  </div>
                  <StatusText status={apr.status} />
                </div>
                <pre className="text-xs font-mono p-3 rounded bg-slate-950 text-slate-200 overflow-x-auto">
                  {apr.proposedCommand}
                </pre>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Policy trigger: {apr.policyReason}
                </div>
                {apr.status === 'pending' ? (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onDecideApproval(apr.id, 'rejected')}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => onDecideApproval(apr.id, 'approved')}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
                    >
                      Approve & log decision
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">
                    Decided by {apr.decidedBy || 'Administrator'}
                    {apr.decidedAt ? ` · ${formatRelativeTime(apr.decidedAt)}` : ''}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (mode === 'audit') {
    const filtered = auditEvents.filter((ev) => {
      const matchesSev = auditSeverity === 'all' || ev.severity === auditSeverity;
      const q = auditSearch.toLowerCase();
      const matchesText =
        !q ||
        ev.action.toLowerCase().includes(q) ||
        ev.actor.toLowerCase().includes(q) ||
        ev.target.toLowerCase().includes(q) ||
        ev.details.toLowerCase().includes(q);
      return matchesSev && matchesText;
    });

    const exportCsv = () => {
      const header = 'id,timestamp,actor,role,category,action,target,severity,outcome,details';
      const rows = filtered.map((e) =>
        [e.id, e.timestamp, e.actor, e.actorRole, e.category, e.action, e.target, e.severity, e.outcome, e.details]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(',')
      );
      const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'aetherops_audit_log.csv';
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="space-y-6">
        <SectionHeader
          title="Audit Logs"
          description="Immutable record of user actions, agent invocations, command validations, approvals, RAG retrievals, and Power BI operations. Secrets and private keys are redacted before logging."
          actions={
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          }
        />

        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
              placeholder="Search actor, action, target..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10151E] text-slate-900 dark:text-slate-100"
            />
          </div>
          <select
            value={auditSeverity}
            onChange={(e) => setAuditSeverity(e.target.value)}
            className="text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10151E] text-slate-900 dark:text-slate-100"
          >
            <option value="all">All severities</option>
            <option value="info">info</option>
            <option value="warning">warning</option>
            <option value="high">high</option>
            <option value="critical">critical</option>
          </select>
        </div>

        <div className="bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800/80">
                  <th className="py-3 px-4 font-medium">Action & Details</th>
                  <th className="py-3 px-3 font-medium">Actor</th>
                  <th className="py-3 px-3 font-medium">Severity</th>
                  <th className="py-3 px-3 font-medium">Outcome</th>
                  <th className="py-3 px-4 font-medium text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filtered.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 max-w-md">
                      <div className="font-mono font-medium text-slate-900 dark:text-slate-100">{ev.action}</div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">{ev.target} — {ev.details}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                      <div>{ev.actor}</div>
                      <div className="text-[11px] text-slate-500">{ev.actorRole}</div>
                    </td>
                    <td className="py-3 px-3"><StatusText status={ev.severity} /></td>
                    <td className="py-3 px-3"><StatusText status={ev.outcome} /></td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                      {formatRelativeTime(ev.timestamp)}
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

  if (mode === 'usage') {
    const totalTokens = usageSeries.reduce((s, p) => s + p.tokens, 0);
    const totalCost = usageSeries.reduce((s, p) => s + p.costUsd, 0);
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Usage & Billing"
          description="Monitor token consumption, estimated LLM expenditure, and per-provider budget utilization."
        />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg">
            <div className="text-xs text-slate-500">7-day tokens</div>
            <div className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
              {formatNumber(totalTokens)}
            </div>
          </div>
          <div className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg">
            <div className="text-xs text-slate-500">7-day estimated cost</div>
            <div className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
              ${totalCost.toFixed(2)} USD
            </div>
          </div>
          <div className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg">
            <div className="text-xs text-slate-500">Monthly budget cap</div>
            <div className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
              ${providers.filter((p) => p.enabled).reduce((s, p) => s + p.monthlyBudgetUsd, 0)} USD
            </div>
          </div>
        </div>

        <div className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            Daily Estimated Spend (USD)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={usageSeries} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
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
                <Bar dataKey="costUsd" name="Cost (USD)" fill="#3B82F6" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'users') {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="User Management"
          description="Role-based access control across 6 enterprise permission tiers enforced server-side and in Firestore security rules."
        />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!inviteEmail.trim() || !inviteName.trim()) return;
            onInviteUser({
              id: makeId('usr'),
              name: inviteName.trim(),
              email: inviteEmail.trim(),
              role: inviteRole,
              workspace: 'Core Operations',
              lastActive: new Date().toISOString(),
              mfaEnabled: false,
              status: 'invited',
            });
            setInviteEmail('');
            setInviteName('');
          }}
          className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
        >
          <input
            required
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            placeholder="Full name"
            className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
          />
          <input
            required
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="user@company.com"
            className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as UserRole)}
            className="px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
          >
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            Invite user
          </button>
        </form>

        <div className="bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800/80">
                  <th className="py-3 px-4 font-medium">User</th>
                  <th className="py-3 px-3 font-medium">Role</th>
                  <th className="py-3 px-3 font-medium">Workspace</th>
                  <th className="py-3 px-3 font-medium">MFA</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{u.name}</div>
                      <div className="text-slate-500 font-mono text-[11px]">{u.email}</div>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        value={u.role}
                        aria-label={`Role for ${u.name}`}
                        onChange={(e) => onUpdateUserRole(u.id, e.target.value as UserRole)}
                        className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
                      >
                        {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{u.workspace}</td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{u.mfaEnabled ? 'Enabled' : 'Pending'}</td>
                    <td className="py-3 px-4"><StatusText status={u.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Settings & Deployment Readiness
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Settings & Deployment Readiness"
        description="Server-side integration status, security architecture summary, and companion infrastructure deliverables included in the repository."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            External Integration Readiness
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
            {health ? (
              Object.entries(health).map(([key, val]) => (
                <div key={key} className="py-2.5 flex items-center justify-between">
                  <span className="font-mono text-slate-700 dark:text-slate-300">{key}</span>
                  <StatusText status={val === 'configured' ? 'connected' : 'needs_credentials'} />
                </div>
              ))
            ) : (
              <div className="py-3 text-slate-500">Checking backend readiness...</div>
            )}
          </div>
        </div>

        <div className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Repository Deployment Blueprints
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs text-slate-600 dark:text-slate-400">
            <div className="py-2.5 flex justify-between"><span className="font-mono text-slate-800 dark:text-slate-200">docker-compose.yml</span><span>Postgres, Redis, Qdrant, API, Worker</span></div>
            <div className="py-2.5 flex justify-between"><span className="font-mono text-slate-800 dark:text-slate-200">worker/execution_worker.py</span><span>Restricted 1 GB Linux VM worker</span></div>
            <div className="py-2.5 flex justify-between"><span className="font-mono text-slate-800 dark:text-slate-200">docs/postgres_schema.sql</span><span>Normalized 30+ table DDL</span></div>
            <div className="py-2.5 flex justify-between"><span className="font-mono text-slate-800 dark:text-slate-200">docs/langgraph_orchestrator.py</span><span>Python FastAPI + LangGraph blueprint</span></div>
            <div className="py-2.5 flex justify-between"><span className="font-mono text-slate-800 dark:text-slate-200">firestore.rules</span><span>RBAC & schema-validated cloud rules</span></div>
            <div className="py-2.5 flex justify-between"><span className="font-mono text-slate-800 dark:text-slate-200">README.md</span><span>Architecture, security & deployment guide</span></div>
          </div>
        </div>
      </div>

      <div className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
          System Architecture Flow
        </h2>
        <pre className="text-[11px] font-mono p-4 rounded-md bg-slate-950 text-slate-200 overflow-x-auto leading-5">
{`[User / Browser UI (React + Vite / Dual Theme)]
       │  HTTPS + SSE Streaming + Firebase Google Auth
       ▼
[AetherOps API Gateway (server.ts / FastAPI Blueprint)]
  ├─ Unified LLM Adapter ──► Google Gemini API (server-side only) / OpenAI / Anthropic / Ollama
  ├─ Multi-Agent Supervisor ─► 12 Specialist Agents (max delegation depth = 3)
  ├─ Security Guardrails ──► Prompt Injection Guard · Secret Redactor · Command Policy · SSRF Filter
  ├─ Hybrid RAG Engine ───► RBAC Filter · BM25 + Embeddings (Qdrant / Firestore) · Citations
  ├─ Power BI Service ────► Microsoft Entra ID (server-side) · DAX/M Generator · Approval-Gated Refresh
  └─ Execution Gateway ───► Preflight Check · Approval Queue · Restricted Worker API
                                │
                                ▼
                   [ops-vm-01 · 1 GB RAM Linux VM]
                   (1 concurrent lightweight job, 128 MB OS headroom)`}
        </pre>
      </div>
    </div>
  );
}
