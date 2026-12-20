import { useState } from 'react';
import { Lock, Network, Plus, RefreshCw, Trash2, Wrench, Edit3 } from 'lucide-react';
import type { MCPServerConfig, MCPTransport } from '../../types/platform';
import { SectionHeader, StatusText } from '../shared/UIPrimitives';
import { encryptPayload, maskEnvelope } from '../../lib/cryptoVault';
import { authedFetch } from '../../lib/apiClient';
import { cn, makeId } from '../../lib/utils';

const TRANSPORTS: Array<{ value: MCPTransport; label: string; group: string }> = [
  { value: 'streamable-http', label: 'Streamable HTTP (MCP)', group: 'MCP' },
  { value: 'sse', label: 'Server-Sent Events (MCP)', group: 'MCP' },
  { value: 'stdio', label: 'Stdio Worker (MCP)', group: 'MCP' },
  { value: 'websocket', label: 'WebSocket (MCP)', group: 'MCP' },
  { value: 'rest-api', label: 'REST API', group: 'API' },
  { value: 'graphql', label: 'GraphQL', group: 'API' },
  { value: 'grpc', label: 'gRPC', group: 'API' },
  { value: 'webhook', label: 'Webhook', group: 'API' },
  { value: 'postgresql', label: 'PostgreSQL', group: 'Database' },
  { value: 'mysql', label: 'MySQL', group: 'Database' },
  { value: 'mssql', label: 'SQL Server', group: 'Database' },
  { value: 'mongodb', label: 'MongoDB', group: 'Database' },
  { value: 'redis', label: 'Redis', group: 'Database' },
  { value: 'ssh-sftp', label: 'SSH / SFTP', group: 'Infra' },
  { value: 's3-blob', label: 'S3 / Object Storage', group: 'Infra' },
  { value: 'powerbi-rest', label: 'Power BI REST', group: 'Enterprise' },
  { value: 'jira-servicenow', label: 'Jira / ServiceNow', group: 'Enterprise' },
  { value: 'slack-teams', label: 'Slack / Teams', group: 'Enterprise' },
  { value: 'erp-sap', label: 'ERP / SAP', group: 'Enterprise' },
];

export function McpConnectorsView({
  mcpServers,
  onSaveMcp,
  onDeleteMcp,
  onToggleMcp,
}: {
  mcpServers: MCPServerConfig[];
  onSaveMcp: (srv: MCPServerConfig) => void;
  onDeleteMcp: (id: string) => void;
  onToggleMcp: (id: string) => void;
}) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MCPServerConfig | null>(null);
  const [transportFilter, setTransportFilter] = useState<string>('All');
  const [probingId, setProbingId] = useState<string | null>(null);
  const [probeMsg, setProbeMsg] = useState<Record<string, { ok: boolean; msg: string }>>({});

  const [form, setForm] = useState({
    name: '',
    description: '',
    transport: 'streamable-http' as MCPTransport,
    endpoint: '',
    authType: 'bearer-env' as MCPServerConfig['authType'],
    credentialEnvRef: 'MCP_CONNECTOR_TOKEN',
    allowlistedHost: '',
    workspace: 'Core Operations',
    timeoutSec: 30,
    retryCount: 2,
    sensitiveNote: '',
    vaultPassphrase: '',
    toolsCsv: 'list_records, query_status',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      description: '',
      transport: 'streamable-http',
      endpoint: '',
      authType: 'bearer-env',
      credentialEnvRef: 'MCP_CUSTOM_TOKEN',
      allowlistedHost: '',
      workspace: 'Core Operations',
      timeoutSec: 30,
      retryCount: 2,
      sensitiveNote: '',
      vaultPassphrase: '',
      toolsCsv: 'list_records, query_status',
    });
    setShowForm(true);
  };

  const openEdit = (srv: MCPServerConfig) => {
    setEditing(srv);
    setForm({
      name: srv.name,
      description: srv.description,
      transport: srv.transport,
      endpoint: srv.endpoint,
      authType: srv.authType,
      credentialEnvRef: srv.credentialEnvRef,
      allowlistedHost: srv.allowlistedHost,
      workspace: srv.workspace,
      timeoutSec: srv.timeoutSec,
      retryCount: srv.retryCount,
      sensitiveNote: '',
      vaultPassphrase: '',
      toolsCsv: srv.discoveredTools.map((t) => t.name).join(', '),
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.endpoint.trim()) return;

    let encryptedMetadataEnvelope = editing?.encryptedMetadataEnvelope;
    if (form.sensitiveNote.trim() && form.vaultPassphrase.length >= 8) {
      encryptedMetadataEnvelope = await encryptPayload(form.sensitiveNote.trim(), form.vaultPassphrase);
    }

    const parsedTools = form.toolsCsv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((name) => {
        const existingTool = editing?.discoveredTools.find((t) => t.name === name);
        return (
          existingTool || {
            name,
            description: `Tool exposed by ${form.name.trim()} (${form.transport})`,
            riskLevel: /delete|write|merge|drop|exec|escalat/i.test(name) ? ('high' as const) : ('low' as const),
            requiresApproval: /delete|write|merge|drop|exec|escalat/i.test(name),
          }
        );
      });

    const host =
      form.allowlistedHost.trim() ||
      (() => {
        try {
          if (/^https?:\/\//i.test(form.endpoint)) return new URL(form.endpoint).hostname;
        } catch {
          // ignore
        }
        return 'custom-connector';
      })();

    onSaveMcp({
      id: editing?.id || makeId('mcp'),
      name: form.name.trim(),
      description: form.description.trim() || `${form.transport} connector`,
      transport: form.transport,
      endpoint: form.endpoint.trim(),
      authType: form.authType,
      credentialEnvRef: form.credentialEnvRef.trim() || 'NONE',
      workspace: form.workspace,
      status: form.transport === 'stdio' ? 'connected' : editing?.status || 'needs_credentials',
      enabled: editing?.enabled ?? true,
      timeoutSec: Number(form.timeoutSec) || 30,
      retryCount: Number(form.retryCount) || 2,
      allowlistedHost: host,
      encryptedMetadataEnvelope,
      discoveredTools: parsedTools,
      tags: [form.transport, 'connector'],
    });
    setShowForm(false);
    setEditing(null);
  };

  const handleProbe = async (srv: MCPServerConfig) => {
    setProbingId(srv.id);
    try {
      const res = await authedFetch('/api/v1/mcp/probe', {
        method: 'POST',
        body: JSON.stringify({
          name: srv.name,
          transport: srv.transport,
          endpoint: srv.endpoint,
          credentialEnvRef: srv.credentialEnvRef,
          allowlistedHost: srv.allowlistedHost,
        }),
      });
      const data = await res.json();
      setProbeMsg((prev) => ({
        ...prev,
        [srv.id]: { ok: Boolean(data.connected), msg: data.message || data.error || 'Probe completed.' },
      }));
      if (data.status && data.status !== srv.status) {
        onSaveMcp({
          ...srv,
          status: data.status,
          lastProbedAt: data.checkedAt || new Date().toISOString(),
          latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : srv.latencyMs,
        });
      }
    } catch (err) {
      setProbeMsg((prev) => ({
        ...prev,
        [srv.id]: { ok: false, msg: err instanceof Error ? err.message : 'Probe failed.' },
      }));
    } finally {
      setProbingId(null);
    }
  };

  const filterGroups = ['All', 'MCP', 'API', 'Database', 'Infra', 'Enterprise'];
  const visible = mcpServers.filter((s) => {
    if (transportFilter === 'All') return true;
    const meta = TRANSPORTS.find((t) => t.value === s.transport);
    return meta?.group === transportFilter;
  });

  return (
    <div className="space-y-6">
      <SectionHeader
        title="MCP & Connectivity Hub"
        description="Connect multiple MCP servers (Streamable HTTP, SSE, Stdio, WebSocket) plus REST, GraphQL, gRPC, SQL, S3, Power BI, ITSM, Slack/Teams, and ERP systems. All credentials reference server environment variables or encrypted metadata envelopes."
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
          >
            <Plus className="w-3.5 h-3.5" />
            Add MCP / Connector
          </button>
        }
      />

      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-md w-fit overflow-x-auto max-w-full">
        {filterGroups.map((grp) => (
          <button
            key={grp}
            type="button"
            onClick={() => setTransportFilter(grp)}
            className={cn(
              'px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap',
              transportFilter === grp
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            )}
          >
            {grp}
          </button>
        ))}
      </div>

      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="p-5 bg-white dark:bg-[#10151E] border border-blue-500/50 rounded-lg space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {editing ? `Edit connector: ${editing.name}` : 'Register MCP Server or Enterprise Connector'}
            </h2>
            <button type="button" onClick={() => setShowForm(false)} className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Connector name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="SAP ERP MCP Bridge"
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Protocol / Transport</label>
              <select
                value={form.transport}
                onChange={(e) => setForm({ ...form, transport: e.target.value as MCPTransport })}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
              >
                {TRANSPORTS.map((t) => (
                  <option key={t.value} value={t.value}>
                    [{t.group}] {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Auth strategy</label>
              <select
                value={form.authType}
                onChange={(e) => setForm({ ...form, authType: e.target.value as MCPServerConfig['authType'] })}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
              >
                <option value="bearer-env">Bearer token (server env var)</option>
                <option value="api-key-env">API key (server env var)</option>
                <option value="oauth2-ref">OAuth2 / Entra ID reference</option>
                <option value="mtls-cert-ref">mTLS certificate reference</option>
                <option value="ssh-key-ref">SSH key reference</option>
                <option value="none">None (worker-isolated stdio)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Endpoint URI / Command</label>
              <input
                required
                value={form.endpoint}
                onChange={(e) => setForm({ ...form, endpoint: e.target.value })}
                placeholder="https://mcp.example.com/v1 or stdio://worker/my-mcp"
                className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Server env var ref</label>
                <input
                  value={form.credentialEnvRef}
                  onChange={(e) => setForm({ ...form, credentialEnvRef: e.target.value })}
                  placeholder="MCP_ERP_TOKEN"
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Allowlisted host</label>
                <input
                  value={form.allowlistedHost}
                  onChange={(e) => setForm({ ...form, allowlistedHost: e.target.value })}
                  placeholder="mcp.example.com"
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Description</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Purpose, data scope, and rate limits"
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Exposed tools (comma-separated)</label>
              <input
                value={form.toolsCsv}
                onChange={(e) => setForm({ ...form, toolsCsv: e.target.value })}
                placeholder="list_invoices, create_po, delete_entry"
                className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1117] grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Optional encrypted header / routing note (AES-256-GCM)
              </label>
              <input
                value={form.sensitiveNote}
                onChange={(e) => setForm({ ...form, sensitiveNote: e.target.value })}
                placeholder="Tenant routing or mTLS thumbprint note (not raw secret keys)"
                className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10151E] text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Vault passphrase (min 8 chars to encrypt)</label>
              <input
                type="password"
                value={form.vaultPassphrase}
                onChange={(e) => setForm({ ...form, vaultPassphrase: e.target.value })}
                placeholder="••••••••"
                className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10151E] text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700">
              {editing ? 'Update connector' : 'Save connector'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {visible.map((srv) => {
          const pm = probeMsg[srv.id];
          return (
            <div
              key={srv.id}
              className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Network className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {srv.name}
                    </h3>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {srv.transport} · {srv.endpoint}
                  </div>
                </div>
                <StatusText status={srv.enabled ? srv.status : 'disabled'} />
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400">{srv.description}</p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                <span>Auth: <span className="font-mono text-slate-700 dark:text-slate-300">{srv.authType}</span></span>
                <span>Env ref: <span className="font-mono text-slate-700 dark:text-slate-300">{srv.credentialEnvRef}</span></span>
                <span>Host: <span className="font-mono text-slate-700 dark:text-slate-300">{srv.allowlistedHost}</span></span>
                {srv.latencyMs ? <span className="font-mono tabular-nums">{srv.latencyMs}ms</span> : null}
              </div>

              {srv.encryptedMetadataEnvelope && (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-mono">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span className="truncate">{maskEnvelope(srv.encryptedMetadataEnvelope)}</span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/70">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  <Wrench className="w-3 h-3" />
                  Discovered tools ({srv.discoveredTools.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {srv.discoveredTools.map((t) => (
                    <span
                      key={t.name}
                      className={cn(
                        'px-2 py-0.5 rounded font-mono text-[11px] border',
                        t.requiresApproval
                          ? 'border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-950/20'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0D1117]'
                      )}
                    >
                      {t.name}{t.requiresApproval ? ' *' : ''}
                    </span>
                  ))}
                </div>
              </div>

              {pm && (
                <div
                  className={cn(
                    'text-xs p-2.5 rounded border',
                    pm.ok
                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300'
                      : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300'
                  )}
                >
                  {pm.msg}
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={probingId === srv.id}
                    onClick={() => void handleProbe(srv)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className={cn('w-3 h-3', probingId === srv.id && 'animate-spin')} />
                    Probe & discover
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(srv)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Edit3 className="w-3 h-3" />
                    Edit
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleMcp(srv.id)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {srv.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteMcp(srv.id)}
                    aria-label={`Delete ${srv.name}`}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
