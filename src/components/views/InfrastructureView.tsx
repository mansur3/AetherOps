import { useState } from 'react';
import { Play, Plus, RefreshCw, Server, ShieldAlert, Terminal, Trash2 } from 'lucide-react';
import type {
  AgentDefinition,
  ApprovalRequest,
  ExecutionJob,
  LLMProvider,
  ServerNode,
  ToolDefinition,
} from '../../types/platform';
import { SectionHeader, StatusText } from '../shared/UIPrimitives';
import { authedFetch } from '../../lib/apiClient';
import { cn, formatNumber, formatRelativeTime, makeId } from '../../lib/utils';

export function InfrastructureView({
  mode,
  providers,
  tools,
  servers,
  jobs,
  agents,
  onToggleProvider,
  onSaveProvider,
  onDeleteProvider,
  onToggleTool,
  onToggleToolApproval,
  onSaveTool,
  onDeleteTool,
  onAddServer,
  onUpdateServer,
  onDeleteServer,
  onSubmitJob,
  onCancelJob,
  onCreateApproval,
}: {
  mode: 'providers' | 'tools' | 'servers' | 'executions';
  providers: LLMProvider[];
  tools: ToolDefinition[];
  servers: ServerNode[];
  jobs: ExecutionJob[];
  agents: AgentDefinition[];
  onToggleProvider: (id: string) => void;
  onSaveProvider?: (p: LLMProvider) => void;
  onDeleteProvider?: (id: string) => void;
  onToggleTool: (id: string) => void;
  onToggleToolApproval: (id: string) => void;
  onSaveTool?: (t: ToolDefinition) => void;
  onDeleteTool?: (id: string) => void;
  onAddServer: (srv: ServerNode) => void;
  onUpdateServer?: (srv: ServerNode) => void;
  onDeleteServer: (id: string) => void;
  onSubmitJob: (job: ExecutionJob) => void;
  onCancelJob: (id: string) => void;
  onCreateApproval: (apr: ApprovalRequest) => void;
}) {
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [testingId, setTestingId] = useState<string | null>(null);
  const [toolFilter, setToolFilter] = useState('All');

  // Add Server form
  const [showAddServer, setShowAddServer] = useState(false);
  const [srvForm, setSrvForm] = useState({
    name: '',
    host: '',
    sshPort: 2222,
    username: 'worker_exec',
    os: 'linux' as 'linux' | 'windows',
    environment: 'sandbox' as ServerNode['environment'],
    ramTotalMb: 1024,
    workspace: 'Core Operations',
  });
  const [srvMsg, setSrvMsg] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  // Submit Execution Job form
  const [jobCmd, setJobCmd] = useState('python3 /workspace/scripts/check_health.py --light');
  const [jobRuntime, setJobRuntime] = useState<ExecutionJob['runtime']>('python');
  const [jobServerId, setJobServerId] = useState(servers[0]?.id || 'srv-ops-vm-01');
  const [jobAgentId, setJobAgentId] = useState(agents[3]?.id || agents[0]?.id || 'agent-python');
  const [jobEvaluating, setJobEvaluating] = useState(false);
  const [jobNotice, setJobNotice] = useState<string | null>(null);

  // Custom Provider & Tool forms
  const [showAddProvider, setShowAddProvider] = useState(false);
  const [provForm, setProvForm] = useState({ name: '', providerType: 'openai-compatible' as LLMProvider['providerType'], endpoint: '', defaultModel: '', configuredViaEnv: 'CUSTOM_LLM_API_KEY', monthlyBudgetUsd: 100 });
  const [showAddTool, setShowAddTool] = useState(false);
  const [toolForm, setToolForm] = useState({ name: '', category: 'MCP' as ToolDefinition['category'], description: '', executionType: 'api' as ToolDefinition['executionType'], endpointRef: '', maxRamMb: 64, requiresApproval: true });
  const [editingServer, setEditingServer] = useState<ServerNode | null>(null);

  const handleTestProvider = async (id: string) => {
    setTestingId(id);
    try {
      const res = await authedFetch('/api/v1/providers/test', {
        method: 'POST',
        body: JSON.stringify({ providerId: id }),
      });
      const data = await res.json();
      setTestResults((prev) => ({
        ...prev,
        [id]: { ok: Boolean(data.connected), msg: data.message || (data.connected ? 'Connected.' : 'Unavailable.') },
      }));
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [id]: { ok: false, msg: err instanceof Error ? err.message : 'Test request failed.' },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleRegisterServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srvForm.name.trim() || !srvForm.host.trim()) return;
    setProbing(true);
    setSrvMsg(null);
    try {
      const res = await authedFetch('/api/v1/execution/preflight', {
        method: 'POST',
        body: JSON.stringify({
          name: srvForm.name.trim(),
          host: srvForm.host.trim(),
          sshPort: Number(srvForm.sshPort),
          os: srvForm.os,
          ramTotalMb: Number(srvForm.ramTotalMb),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSrvMsg(data.error || 'Preflight validation failed.');
        return;
      }
      const newServer: ServerNode = {
        id: makeId('srv'),
        name: srvForm.name.trim(),
        environment: srvForm.environment,
        os: srvForm.os,
        host: srvForm.host.trim(),
        sshPort: Number(srvForm.sshPort),
        username: srvForm.username.trim() || 'worker_exec',
        authType: 'worker-token-ref',
        credentialRef: `secret://vault/servers/${srvForm.name.trim()}-token`,
        workspace: srvForm.workspace,
        tags: srvForm.ramTotalMb <= 1280 ? ['1gb-ram', 'lightweight-only'] : ['standard-worker'],
        allowedRuntimes: srvForm.os === 'linux' ? ['python', 'bash', 'sql', 'git'] : ['python', 'sql', 'git'],
        maxConcurrentJobs: srvForm.ramTotalMb <= 1280 ? 1 : 2,
        activeJobs: 0,
        status: 'pending_probe',
        cpuLoadPct: 0,
        ramUsedMb: Math.max(256, srvForm.ramTotalMb - data.preflight.ramAvailableMb),
        allowlistedHosts: ['api.github.com'],
        preflight: data.preflight,
      };
      if (editingServer && onUpdateServer) {
        onUpdateServer({
          ...editingServer,
          name: srvForm.name.trim(),
          environment: srvForm.environment,
          os: srvForm.os,
          host: srvForm.host.trim(),
          sshPort: Number(srvForm.sshPort),
          username: srvForm.username.trim() || 'worker_exec',
          workspace: srvForm.workspace,
          maxConcurrentJobs: srvForm.ramTotalMb <= 1280 ? 1 : editingServer.maxConcurrentJobs,
          preflight: { ...data.preflight, ramTotalMb: Number(srvForm.ramTotalMb) },
        });
        setEditingServer(null);
      } else {
        onAddServer(newServer);
      }
      setSrvMsg(data.note);
      setShowAddServer(false);
      setSrvForm({ ...srvForm, name: '', host: '' });
    } catch (err) {
      setSrvMsg(err instanceof Error ? err.message : 'Unable to validate server.');
    } finally {
      setProbing(false);
    }
  };

  const handleDispatchJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobCmd.trim()) return;
    const server = servers.find((s) => s.id === jobServerId) || servers[0];
    const agent = agents.find((a) => a.id === jobAgentId) || agents[0];
    if (!server || !agent) return;

    setJobEvaluating(true);
    setJobNotice(null);
    try {
      const res = await authedFetch('/api/v1/execution/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          command: jobCmd,
          runtime: jobRuntime,
          server: {
            status: server.status,
            allowedRuntimes: server.allowedRuntimes,
            activeJobs: server.activeJobs,
            maxConcurrentJobs: server.maxConcurrentJobs,
            preflight: server.preflight,
          },
        }),
      });
      const evalData = await res.json();
      const jobId = makeId('job');
      const status = !evalData.allowed
        ? 'failed'
        : evalData.requiresApproval
        ? 'waiting_for_approval'
        : 'completed';

      const newJob: ExecutionJob = {
        id: jobId,
        agentId: agent.id,
        agentName: agent.name,
        serverId: server.id,
        serverName: server.name,
        runtime: jobRuntime,
        command: evalData.sanitizedCommand || jobCmd,
        riskLevel: evalData.riskLevel,
        policyNotes: evalData.reasons || [],
        status,
        exitCode: status === 'completed' ? 0 : status === 'failed' ? 126 : undefined,
        stdout:
          status === 'completed'
            ? `[gateway-validated dry-run] Command approved for ${server.name} (${server.preflight.isolationMode}).\nEstimated RAM: ${evalData.estimatedRamMb} MB (within ${Math.max(0, server.preflight.ramAvailableMb - 128)} MB usable headroom).\nNote: Attach worker/execution_worker.py on your remote host for live OS execution.`
            : '',
        stderr: status === 'failed' ? (evalData.reasons || []).join('\n') : '',
        ramPeakMb: status === 'completed' ? Math.min(evalData.estimatedRamMb, server.preflight.ramAvailableMb) : undefined,
        durationMs: status === 'completed' ? 420 : undefined,
        startedAt: new Date().toISOString(),
        completedAt: status === 'completed' || status === 'failed' ? new Date().toISOString() : undefined,
        artifactIds: [],
      };
      onSubmitJob(newJob);

      if (status === 'waiting_for_approval') {
        onCreateApproval({
          id: makeId('apr'),
          jobId,
          agentName: agent.name,
          title: `Approve ${jobRuntime} job on ${server.name}`,
          operationType: 'command_execution',
          riskLevel: evalData.riskLevel === 'high' ? 'high' : 'medium',
          targetResource: `${server.name} (${server.preflight.osVersion})`,
          proposedCommand: evalData.sanitizedCommand || jobCmd,
          policyReason: (evalData.reasons || []).join(' '),
          requestedBy: agent.name,
          requestedAt: new Date().toISOString(),
          status: 'pending',
        });
        setJobNotice(`Job ${jobId} paused at gateway and sent to Approval Centre.`);
      } else if (status === 'failed') {
        setJobNotice(`Job ${jobId} blocked by Execution Gateway security policy.`);
      } else {
        setJobNotice(`Job ${jobId} passed policy & 1 GB RAM headroom validation.`);
      }
    } finally {
      setJobEvaluating(false);
    }
  };

  if (mode === 'providers') {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="LLM Providers"
          description="Unified server-side model adapter managing budgets, retries, timeouts, and connectivity. Credentials stay strictly in server environment variables and are never exposed to the browser."
          actions={
            onSaveProvider && (
              <button
                type="button"
                onClick={() => setShowAddProvider((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
              >
                <Plus className="w-3.5 h-3.5" />
                Add provider
              </button>
            )
          }
        />
        {showAddProvider && onSaveProvider && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!provForm.name.trim() || !provForm.endpoint.trim()) return;
              onSaveProvider({
                id: makeId('prov'),
                name: provForm.name.trim(),
                providerType: provForm.providerType,
                endpoint: provForm.endpoint.trim(),
                defaultModel: provForm.defaultModel.trim() || 'gpt-4o-mini',
                models: [provForm.defaultModel.trim() || 'gpt-4o-mini'],
                enabled: true,
                configuredViaEnv: provForm.configuredViaEnv.trim() || 'CUSTOM_LLM_API_KEY',
                status: 'needs_credentials',
                monthlyBudgetUsd: Number(provForm.monthlyBudgetUsd) || 100,
                currentSpendUsd: 0,
                timeoutSec: 60,
                maxRetries: 2,
                tokenCount30d: 0,
                avgLatencyMs: 0,
                isCustom: true,
              });
              setShowAddProvider(false);
              setProvForm({ name: '', providerType: 'openai-compatible', endpoint: '', defaultModel: '', configuredViaEnv: 'CUSTOM_LLM_API_KEY', monthlyBudgetUsd: 100 });
            }}
            className="p-5 bg-white dark:bg-[#10151E] border border-blue-500/50 rounded-lg grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <input required value={provForm.name} onChange={(e) => setProvForm({ ...provForm, name: e.target.value })} placeholder="Provider name" className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
            <input required value={provForm.endpoint} onChange={(e) => setProvForm({ ...provForm, endpoint: e.target.value })} placeholder="https://api.example.com/v1" className="px-3 py-2 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
            <input value={provForm.defaultModel} onChange={(e) => setProvForm({ ...provForm, defaultModel: e.target.value })} placeholder="Default model ID" className="px-3 py-2 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
            <input value={provForm.configuredViaEnv} onChange={(e) => setProvForm({ ...provForm, configuredViaEnv: e.target.value })} placeholder="SERVER_ENV_VAR_NAME" className="px-3 py-2 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
            <input type="number" value={provForm.monthlyBudgetUsd} onChange={(e) => setProvForm({ ...provForm, monthlyBudgetUsd: Number(e.target.value) })} placeholder="Monthly budget USD" className="px-3 py-2 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddProvider(false)} className="px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-md">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs text-white bg-blue-600 rounded-md">Save provider</button>
            </div>
          </form>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {providers.map((p) => {
            const tr = testResults[p.id];
            return (
              <div
                key={p.id}
                className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {p.name}
                    </h3>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                      {p.endpoint}
                    </div>
                  </div>
                  <StatusText status={p.status} />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/70 text-xs">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Default model</div>
                    <div className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5">{p.defaultModel}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">30d usage</div>
                    <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                      {formatNumber(p.tokenCount30d)} tok
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Budget spend</div>
                    <div className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 mt-0.5">
                      ${p.currentSpendUsd.toFixed(2)} / ${p.monthlyBudgetUsd}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Server credential variable: <code className="font-mono px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{p.configuredViaEnv}</code> · timeout {p.timeoutSec}s · max {p.maxRetries} retries
                </div>

                {tr && (
                  <div
                    className={cn(
                      'text-xs px-3 py-2 rounded border',
                      tr.ok
                        ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300'
                        : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/25 text-amber-800 dark:text-amber-300'
                    )}
                  >
                    {tr.msg}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    disabled={testingId === p.id}
                    onClick={() => void handleTestProvider(p.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className={cn('w-3.5 h-3.5', testingId === p.id && 'animate-spin')} />
                    Test connectivity
                  </button>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleProvider(p.id)}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {p.enabled ? 'Disable provider' : 'Enable provider'}
                    </button>
                    {p.isCustom && onDeleteProvider && (
                      <button
                        type="button"
                        onClick={() => onDeleteProvider(p.id)}
                        className="text-slate-400 hover:text-red-600"
                        aria-label={`Delete ${p.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'tools') {
    const categories = ['All', ...Array.from(new Set(tools.map((t) => t.category)))];
    const filtered = tools.filter((t) => toolFilter === 'All' || t.category === toolFilter);
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Tool Registry"
          description="Central registry of authorised agent tools with strict input schemas, memory ceilings, permission tiers, and approval requirements. Create custom REST, SQL, script, or MCP tools."
          actions={
            onSaveTool && (
              <button
                type="button"
                onClick={() => setShowAddTool((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
              >
                <Plus className="w-3.5 h-3.5" />
                Create tool
              </button>
            )
          }
        />
        {showAddTool && onSaveTool && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!toolForm.name.trim()) return;
              onSaveTool({
                id: makeId('tool'),
                name: toolForm.name.trim(),
                category: toolForm.category,
                description: toolForm.description.trim() || 'Custom workspace tool.',
                executionType: toolForm.executionType,
                endpointRef: toolForm.endpointRef.trim() || undefined,
                inputSchemaSummary: '{ payload: string }',
                outputSchemaSummary: '{ result: object }',
                permissionRequired: 'Developer',
                timeoutSec: 30,
                maxRamMb: Number(toolForm.maxRamMb) || 64,
                requiresApproval: toolForm.requiresApproval,
                enabled: true,
                callsCount: 0,
                isCustom: true,
              });
              setShowAddTool(false);
              setToolForm({ name: '', category: 'MCP', description: '', executionType: 'api', endpointRef: '', maxRamMb: 64, requiresApproval: true });
            }}
            className="p-5 bg-white dark:bg-[#10151E] border border-blue-500/50 rounded-lg grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <input required value={toolForm.name} onChange={(e) => setToolForm({ ...toolForm, name: e.target.value })} placeholder="Tool name" className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
            <select value={toolForm.category} onChange={(e) => setToolForm({ ...toolForm, category: e.target.value as ToolDefinition['category'] })} className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]">
              {['MCP', 'Enterprise', 'Web', 'Filesystem', 'Execution', 'Data', 'RAG', 'Power BI', 'Reporting'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={toolForm.executionType} onChange={(e) => setToolForm({ ...toolForm, executionType: e.target.value as ToolDefinition['executionType'] })} className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]">
              {['mcp', 'api', 'gateway', 'sandbox', 'internal'].map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input value={toolForm.description} onChange={(e) => setToolForm({ ...toolForm, description: e.target.value })} placeholder="Description" className="md:col-span-2 px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <input type="checkbox" checked={toolForm.requiresApproval} onChange={(e) => setToolForm({ ...toolForm, requiresApproval: e.target.checked })} />
                Approval
              </label>
              <button type="submit" className="px-4 py-2 text-xs text-white bg-blue-600 rounded-md">Save tool</button>
            </div>
          </form>
        )}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-md w-fit overflow-x-auto max-w-full">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setToolFilter(cat)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap',
                toolFilter === cat
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800/80">
                  <th className="py-3 px-4 font-medium">Tool</th>
                  <th className="py-3 px-3 font-medium">Category</th>
                  <th className="py-3 px-3 font-medium">Execution</th>
                  <th className="py-3 px-3 font-medium text-right">Max RAM</th>
                  <th className="py-3 px-3 font-medium">Approval</th>
                  <th className="py-3 px-4 font-medium text-right">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filtered.map((tool) => (
                  <tr key={tool.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 max-w-xs">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{tool.name}</div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">{tool.description}</div>
                      <div className="font-mono text-[11px] text-slate-400 mt-0.5 truncate">{tool.inputSchemaSummary}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{tool.category}</td>
                    <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-300">{tool.executionType}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {tool.maxRamMb} MB
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => onToggleToolApproval(tool.id)}
                        className="text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                      >
                        {tool.requiresApproval ? 'Required' : 'Optional'}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2.5 justify-end">
                        <button
                          type="button"
                          onClick={() => onToggleTool(tool.id)}
                          className="hover:underline"
                        >
                          <StatusText status={tool.enabled ? 'active' : 'disabled'} />
                        </button>
                        {tool.isCustom && onDeleteTool && (
                          <button
                            type="button"
                            onClick={() => onDeleteTool(tool.id)}
                            className="text-slate-400 hover:text-red-600"
                            aria-label={`Delete ${tool.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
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

  if (mode === 'servers') {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Server Management"
          description="Register Linux or Windows virtual machines connected through the restricted Execution Worker API. Initial node ops-vm-01 is configured conservatively for 1 GB RAM with 1 concurrent lightweight job."
          actions={
            <button
              type="button"
              onClick={() => setShowAddServer((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Add server
            </button>
          }
        />

        {srvMsg && (
          <div className="p-3 rounded-md border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 text-xs text-blue-900 dark:text-blue-200">
            {srvMsg}
          </div>
        )}

        {showAddServer && (
          <form
            onSubmit={(e) => void handleRegisterServer(e)}
            className="p-5 bg-white dark:bg-[#10151E] border border-blue-500/50 rounded-lg space-y-4"
          >
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Register Virtual Machine & Run Preflight Check
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Server name</label>
                <input
                  required
                  value={srvForm.name}
                  onChange={(e) => setSrvForm({ ...srvForm, name: e.target.value })}
                  placeholder="edge-vm-03"
                  className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Hostname or IP</label>
                <input
                  required
                  value={srvForm.host}
                  onChange={(e) => setSrvForm({ ...srvForm, host: e.target.value })}
                  placeholder="10.24.0.42"
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">OS</label>
                <select
                  value={srvForm.os}
                  onChange={(e) => setSrvForm({ ...srvForm, os: e.target.value as 'linux' | 'windows' })}
                  className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
                >
                  <option value="linux">Linux (SSH / Worker API)</option>
                  <option value="windows">Windows (Adapter interface ready)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">SSH port</label>
                <input
                  type="number"
                  value={srvForm.sshPort}
                  onChange={(e) => setSrvForm({ ...srvForm, sshPort: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Total RAM (MB)</label>
                <input
                  type="number"
                  min={256}
                  value={srvForm.ramTotalMb}
                  onChange={(e) => setSrvForm({ ...srvForm, ramTotalMb: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Worker username</label>
                <input
                  value={srvForm.username}
                  onChange={(e) => setSrvForm({ ...srvForm, username: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddServer(false)}
                className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={probing}
                className="px-4 py-2 text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
              >
                {probing ? 'Running preflight...' : 'Validate & register server'}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {servers.map((srv) => {
            const ramPct = Math.round((srv.ramUsedMb / srv.preflight.ramTotalMb) * 100);
            return (
              <div
                key={srv.id}
                className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Server className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <h3 className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {srv.name}
                      </h3>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {srv.preflight.osVersion} · {srv.host}:{srv.sshPort} · {srv.environment}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusText status={srv.status} />
                    {onUpdateServer && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingServer(srv);
                          setSrvForm({
                            name: srv.name,
                            host: srv.host,
                            sshPort: srv.sshPort,
                            username: srv.username,
                            os: srv.os,
                            environment: srv.environment,
                            ramTotalMb: srv.preflight.ramTotalMb,
                            workspace: srv.workspace,
                          });
                          setShowAddServer(true);
                        }}
                        className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        Edit
                      </button>
                    )}
                    {srv.id !== 'srv-ops-vm-01' && (
                      <button
                        type="button"
                        onClick={() => onDeleteServer(srv.id)}
                        aria-label={`Remove ${srv.name}`}
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* RAM Bar */}
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-500 dark:text-slate-400">Memory envelope</span>
                    <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {srv.ramUsedMb} / {srv.preflight.ramTotalMb} MB ({ramPct}%) · {srv.preflight.ramAvailableMb} MB free
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        ramPct > 80 ? 'bg-red-500' : ramPct > 60 ? 'bg-amber-500' : 'bg-blue-600'
                      )}
                      style={{ width: `${Math.min(100, ramPct)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-slate-800/70">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Isolation mode</div>
                    <div className="font-mono font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {srv.preflight.isolationMode}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">CPU / Disk free</div>
                    <div className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {srv.preflight.cpuCores} vCPU · {srv.preflight.diskAvailableGb} GB
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Concurrency cap</div>
                    <div className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {srv.activeJobs} / {srv.maxConcurrentJobs} active
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Python / Node</div>
                    <div className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                      {srv.preflight.pythonVersion} · {srv.preflight.nodeVersion}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Network policy</div>
                    <div className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                      {srv.preflight.networkPolicy}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Runtimes</div>
                    <div className="font-mono text-slate-800 dark:text-slate-200 mt-0.5">
                      {srv.allowedRuntimes.join(', ')}
                    </div>
                  </div>
                </div>

                {srv.preflight.isolationMode === 'restricted-subprocess' && (
                  <div className="flex items-start gap-2 text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/60 p-2.5 rounded">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      Docker unavailable on this 1 GB node. Operating in explicitly restricted subprocess mode — not equivalent to rootless container isolation.
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Execution Monitor
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Execution Monitor"
        description="Submit jobs through the authenticated Execution Gateway. Every command is evaluated against policy blocklists, the approval matrix, and 1 GB VM RAM headroom prior to dispatch."
      />

      <form
        onSubmit={(e) => void handleDispatchJob(e)}
        className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-3"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
          <Terminal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Validate & Dispatch Execution Job
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <select
            aria-label="Target server"
            value={jobServerId}
            onChange={(e) => setJobServerId(e.target.value)}
            className="text-xs font-mono px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
          >
            {servers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.preflight.ramAvailableMb} MB free)
              </option>
            ))}
          </select>
          <select
            aria-label="Execution runtime"
            value={jobRuntime}
            onChange={(e) => setJobRuntime(e.target.value as ExecutionJob['runtime'])}
            className="text-xs font-mono px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
          >
            <option value="python">python</option>
            <option value="bash">bash</option>
            <option value="sql">sql</option>
            <option value="git">git</option>
            <option value="node">node</option>
          </select>
          <select
            aria-label="Executing agent"
            value={jobAgentId}
            onChange={(e) => setJobAgentId(e.target.value)}
            className="text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
          >
            {agents.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={jobCmd}
            onChange={(e) => setJobCmd(e.target.value)}
            placeholder="Enter script or command (e.g., rm ./tmp/cache.csv or python3 -c 'import torch')"
            className="flex-1 font-mono text-xs px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={jobEvaluating}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            {jobEvaluating ? 'Evaluating...' : 'Validate & queue'}
          </button>
        </div>
        {jobNotice && (
          <div className="text-xs text-slate-700 dark:text-slate-300 pt-1">{jobNotice}</div>
        )}
      </form>

      <div className="space-y-3">
        {jobs.map((job) => (
          <div
            key={job.id}
            className="p-4 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2 text-xs">
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{job.id}</span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-700 dark:text-slate-300">{job.agentName}</span>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-slate-500">{job.serverName} ({job.runtime})</span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500">risk: {job.riskLevel}</span>
              </div>
              <div className="flex items-center gap-3">
                <StatusText status={job.status} />
                {(job.status === 'running' || job.status === 'waiting_for_approval' || job.status === 'queued') && (
                  <button
                    type="button"
                    onClick={() => onCancelJob(job.id)}
                    className="text-xs text-red-600 dark:text-red-400 hover:underline"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
            <pre className="text-xs font-mono p-2.5 rounded bg-slate-950 text-slate-200 overflow-x-auto">
              {job.command}
            </pre>
            {job.policyNotes.length > 0 && (
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Policy: {job.policyNotes.join(' ')}
              </div>
            )}
            {(job.stdout || job.stderr) && (
              <div className="grid grid-cols-1 gap-2">
                {job.stdout && (
                  <pre className="text-[11px] font-mono p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1117] text-slate-700 dark:text-slate-300 overflow-x-auto whitespace-pre-wrap">
                    {job.stdout}
                  </pre>
                )}
                {job.stderr && (
                  <pre className="text-[11px] font-mono p-2.5 rounded border border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/25 text-red-700 dark:text-red-300 overflow-x-auto whitespace-pre-wrap">
                    {job.stderr}
                  </pre>
                )}
              </div>
            )}
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              Started {formatRelativeTime(job.startedAt)}
              {job.ramPeakMb !== undefined ? ` · Peak RAM ${job.ramPeakMb} MB` : ''}
              {job.durationMs !== undefined ? ` · ${job.durationMs}ms` : ''}
              {job.exitCode !== undefined ? ` · exit ${job.exitCode}` : ''}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
