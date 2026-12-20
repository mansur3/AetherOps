import { useState } from 'react';
import {
  Briefcase,
  Building2,
  Edit3,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  AgentDefinition,
  ApprovalRequest,
  DepartmentRecord,
  EmployeeRecord,
  EnterpriseCase,
  EnterprisePolicy,
  UserRole,
} from '../../types/platform';
import { SectionHeader, StatusText } from '../shared/UIPrimitives';
import { decryptPayload, encryptPayload, maskEnvelope } from '../../lib/cryptoVault';
import { authedFetch } from '../../lib/apiClient';
import { cn, formatRelativeTime, makeId } from '../../lib/utils';

const ROLES: UserRole[] = [
  'Super Administrator',
  'Organisation Administrator',
  'Developer',
  'Data Analyst',
  'Agent Operator',
  'Read-only User',
];

export function EnterpriseOpsView({
  employees,
  cases,
  departments,
  policies,
  agents,
  onSaveEmployee,
  onDeleteEmployee,
  onSaveCase,
  onDeleteCase,
  onSaveDepartment,
  onDeleteDepartment,
  onSavePolicy,
  onDeletePolicy,
  onCreateApproval,
}: {
  employees: EmployeeRecord[];
  cases: EnterpriseCase[];
  departments: DepartmentRecord[];
  policies: EnterprisePolicy[];
  agents: AgentDefinition[];
  onSaveEmployee: (emp: EmployeeRecord) => void;
  onDeleteEmployee: (id: string) => void;
  onSaveCase: (item: EnterpriseCase) => void;
  onDeleteCase: (id: string) => void;
  onSaveDepartment: (dept: DepartmentRecord) => void;
  onDeleteDepartment: (id: string) => void;
  onSavePolicy: (pol: EnterprisePolicy) => void;
  onDeletePolicy: (id: string) => void;
  onCreateApproval: (apr: ApprovalRequest) => void;
}) {
  const [tab, setTab] = useState<'cases' | 'employees' | 'departments' | 'policies'>('cases');
  const [search, setSearch] = useState('');
  const [triagingId, setTriagingId] = useState<string | null>(null);
  const [decryptTarget, setDecryptTarget] = useState<{ id: string; envelope: string } | null>(null);
  const [decryptPass, setDecryptPass] = useState('');
  const [decryptedText, setDecryptedText] = useState<Record<string, string>>({});
  const [decryptError, setDecryptError] = useState<string | null>(null);

  // Case form
  const [showCaseForm, setShowCaseForm] = useState(false);
  const [editingCase, setEditingCase] = useState<EnterpriseCase | null>(null);
  const [caseForm, setCaseForm] = useState({
    title: '',
    category: 'IT & Access' as EnterpriseCase['category'],
    priority: 'medium' as EnterpriseCase['priority'],
    status: 'open' as EnterpriseCase['status'],
    description: '',
    requesterEmployeeId: employees[0]?.id || '',
    assignedAgentId: agents[0]?.id || 'agent-supervisor',
    secretNote: '',
    passphrase: '',
  });

  // Employee form
  const [showEmpForm, setShowEmpForm] = useState(false);
  const [editingEmp, setEditingEmp] = useState<EmployeeRecord | null>(null);
  const [empForm, setEmpForm] = useState({
    fullName: '',
    email: '',
    departmentId: departments[0]?.id || '',
    title: '',
    managerName: 'Mansur Dewan',
    location: 'Remote',
    role: 'Developer' as UserRole,
    status: 'active' as EmployeeRecord['status'],
    hrNote: '',
    passphrase: '',
  });

  // Department form
  const [showDeptForm, setShowDeptForm] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentRecord | null>(null);
  const [deptForm, setDeptForm] = useState({
    name: '',
    leadName: '',
    headcount: 5,
    monthlyBudgetUsd: 15000,
    spentBudgetUsd: 0,
    kpiTarget: '',
  });

  // Policy form
  const [showPolicyForm, setShowPolicyForm] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<EnterprisePolicy | null>(null);
  const [policyForm, setPolicyForm] = useState({
    name: '',
    scope: 'all' as EnterprisePolicy['scope'],
    enforcement: 'require_approval' as EnterprisePolicy['enforcement'],
    thresholdValue: '',
    conditionSummary: '',
  });

  const handleDecrypt = async () => {
    if (!decryptTarget) return;
    setDecryptError(null);
    try {
      const plain = await decryptPayload(decryptTarget.envelope, decryptPass);
      setDecryptedText((prev) => ({ ...prev, [decryptTarget.id]: plain }));
      setDecryptTarget(null);
      setDecryptPass('');
    } catch {
      setDecryptError('Incorrect passphrase or corrupted encrypted envelope.');
    }
  };

  const handleRunCaseTriage = async (item: EnterpriseCase) => {
    setTriagingId(item.id);
    try {
      const res = await authedFetch('/api/v1/enterprise/triage', {
        method: 'POST',
        body: JSON.stringify({
          title: item.title,
          category: item.category,
          priority: item.priority,
          description: item.description,
          agentName: item.assignedAgentName,
          requesterName: item.requesterName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onSaveCase({ ...item, aiActionPlan: `Error: ${data.error || 'Triage failed.'}` });
        return;
      }
      let approvalId = item.approvalId;
      if (data.requiresApproval && !item.approvalId) {
        approvalId = makeId('apr');
        onCreateApproval({
          id: approvalId,
          agentName: item.assignedAgentName,
          title: `Approve resolution plan: ${item.title}`,
          operationType: item.category === 'Finance & Billing' ? 'database_write' : 'system_config',
          riskLevel: item.priority === 'critical' ? 'critical' : 'high',
          targetResource: `${item.category} / ${item.id}`,
          proposedCommand: data.actionPlan.slice(0, 400),
          policyReason: `Enterprise policy requires human sign-off for ${item.category} (${item.priority}).`,
          requestedBy: item.assignedAgentName,
          requestedAt: new Date().toISOString(),
          status: 'pending',
        });
      }
      onSaveCase({
        ...item,
        aiActionPlan: data.actionPlan,
        status: data.requiresApproval ? 'waiting_for_approval' : 'in_progress',
        approvalId,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setTriagingId(null);
    }
  };

  const submitCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseForm.title.trim()) return;
    const reqEmp = employees.find((x) => x.id === caseForm.requesterEmployeeId);
    const ag = agents.find((x) => x.id === caseForm.assignedAgentId);
    let encryptedPayloadEnvelope = editingCase?.encryptedPayloadEnvelope;
    if (caseForm.secretNote.trim() && caseForm.passphrase.length >= 8) {
      encryptedPayloadEnvelope = await encryptPayload(caseForm.secretNote.trim(), caseForm.passphrase);
    }
    onSaveCase({
      id: editingCase?.id || makeId('case'),
      title: caseForm.title.trim(),
      category: caseForm.category,
      priority: caseForm.priority,
      status: caseForm.status,
      description: caseForm.description.trim() || 'Enterprise request.',
      requesterEmployeeId: caseForm.requesterEmployeeId,
      requesterName: reqEmp?.fullName || 'Workspace User',
      assignedAgentId: caseForm.assignedAgentId,
      assignedAgentName: ag?.name || 'Supervisor Agent',
      encryptedPayloadEnvelope,
      aiActionPlan: editingCase?.aiActionPlan,
      approvalId: editingCase?.approvalId,
      createdAt: editingCase?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setShowCaseForm(false);
    setEditingCase(null);
  };

  const submitEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empForm.fullName.trim() || !empForm.email.trim()) return;
    const dept = departments.find((d) => d.id === empForm.departmentId);
    let encryptedNotesEnvelope = editingEmp?.encryptedNotesEnvelope;
    if (empForm.hrNote.trim() && empForm.passphrase.length >= 8) {
      encryptedNotesEnvelope = await encryptPayload(empForm.hrNote.trim(), empForm.passphrase);
    }
    onSaveEmployee({
      id: editingEmp?.id || makeId('emp'),
      fullName: empForm.fullName.trim(),
      email: empForm.email.trim(),
      departmentId: empForm.departmentId,
      departmentName: dept?.name || 'General',
      title: empForm.title.trim() || 'Specialist',
      managerName: empForm.managerName.trim() || 'Executive Board',
      location: empForm.location.trim() || 'Remote',
      role: empForm.role,
      status: empForm.status,
      assignedAgentIds: editingEmp?.assignedAgentIds || ['agent-rag'],
      encryptedNotesEnvelope,
      joinedAt: editingEmp?.joinedAt || new Date().toISOString().slice(0, 10),
    });
    setShowEmpForm(false);
    setEditingEmp(null);
  };

  const submitDepartment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptForm.name.trim()) return;
    onSaveDepartment({
      id: editingDept?.id || makeId('dept'),
      name: deptForm.name.trim(),
      leadName: deptForm.leadName.trim() || 'Unassigned',
      headcount: Number(deptForm.headcount) || 1,
      monthlyBudgetUsd: Number(deptForm.monthlyBudgetUsd) || 0,
      spentBudgetUsd: Number(deptForm.spentBudgetUsd) || 0,
      kpiTarget: deptForm.kpiTarget.trim() || 'Define quarterly KPI',
      assignedAgentIds: editingDept?.assignedAgentIds || [],
      status: editingDept?.status || 'active',
    });
    setShowDeptForm(false);
    setEditingDept(null);
  };

  const submitPolicy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyForm.name.trim()) return;
    onSavePolicy({
      id: editingPolicy?.id || makeId('pol'),
      name: policyForm.name.trim(),
      scope: policyForm.scope,
      enforcement: policyForm.enforcement,
      thresholdValue: policyForm.thresholdValue.trim() || undefined,
      conditionSummary: policyForm.conditionSummary.trim(),
      enabled: editingPolicy?.enabled ?? true,
      updatedAt: new Date().toISOString(),
    });
    setShowPolicyForm(false);
    setEditingPolicy(null);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Enterprise Operations Hub"
        description="Manage real business workflows, employee directories, departments, budgets, and governance policies with AI agent triage, approval gates, and AES-256-GCM encrypted notes."
      />

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-md overflow-x-auto">
          {[
            { id: 'cases' as const, label: `Business Cases (${cases.length})`, icon: Briefcase },
            { id: 'employees' as const, label: `Employees (${employees.length})`, icon: Users },
            { id: 'departments' as const, label: `Departments (${departments.length})`, icon: Building2 },
            { id: 'policies' as const, label: `Policies (${policies.length})`, icon: ShieldCheck },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap',
                  tab === t.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter records..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#10151E]"
            />
          </div>
          {tab === 'cases' && (
            <button
              type="button"
              onClick={() => {
                setEditingCase(null);
                setCaseForm({
                  title: '',
                  category: 'IT & Access',
                  priority: 'medium',
                  status: 'open',
                  description: '',
                  requesterEmployeeId: employees[0]?.id || '',
                  assignedAgentId: agents[0]?.id || 'agent-supervisor',
                  secretNote: '',
                  passphrase: '',
                });
                setShowCaseForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              New case
            </button>
          )}
          {tab === 'employees' && (
            <button
              type="button"
              onClick={() => {
                setEditingEmp(null);
                setEmpForm({
                  fullName: '',
                  email: '',
                  departmentId: departments[0]?.id || '',
                  title: '',
                  managerName: 'Mansur Dewan',
                  location: 'Remote',
                  role: 'Developer',
                  status: 'active',
                  hrNote: '',
                  passphrase: '',
                });
                setShowEmpForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Add employee
            </button>
          )}
          {tab === 'departments' && (
            <button
              type="button"
              onClick={() => {
                setEditingDept(null);
                setDeptForm({ name: '', leadName: '', headcount: 5, monthlyBudgetUsd: 15000, spentBudgetUsd: 0, kpiTarget: '' });
                setShowDeptForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Add department
            </button>
          )}
          {tab === 'policies' && (
            <button
              type="button"
              onClick={() => {
                setEditingPolicy(null);
                setPolicyForm({ name: '', scope: 'all', enforcement: 'require_approval', thresholdValue: '', conditionSummary: '' });
                setShowPolicyForm(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Add policy
            </button>
          )}
        </div>
      </div>

      {/* Inline decrypt modal */}
      {decryptTarget && (
        <div className="p-4 rounded-lg border border-blue-500/60 bg-white dark:bg-[#10151E] flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Enter AES-256-GCM passphrase to unlock record
            </label>
            <input
              type="password"
              value={decryptPass}
              onChange={(e) => setDecryptPass(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]"
            />
            {decryptError && <div className="text-[11px] text-red-600 mt-1">{decryptError}</div>}
          </div>
          <button
            type="button"
            onClick={() => void handleDecrypt()}
            className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-md"
          >
            Decrypt
          </button>
          <button
            type="button"
            onClick={() => {
              setDecryptTarget(null);
              setDecryptError(null);
            }}
            className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md"
          >
            Cancel
          </button>
        </div>
      )}

      {/* BUSINESS CASES TAB */}
      {tab === 'cases' && (
        <div className="space-y-4">
          {showCaseForm && (
            <form onSubmit={(e) => void submitCase(e)} className="p-5 bg-white dark:bg-[#10151E] border border-blue-500/50 rounded-lg space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  required
                  value={caseForm.title}
                  onChange={(e) => setCaseForm({ ...caseForm, title: e.target.value })}
                  placeholder="Case / issue title"
                  className="md:col-span-2 px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]"
                />
                <select
                  value={caseForm.priority}
                  onChange={(e) => setCaseForm({ ...caseForm, priority: e.target.value as EnterpriseCase['priority'] })}
                  className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]"
                >
                  <option value="low">Low priority</option>
                  <option value="medium">Medium priority</option>
                  <option value="high">High priority</option>
                  <option value="critical">Critical priority</option>
                </select>
                <select
                  value={caseForm.category}
                  onChange={(e) => setCaseForm({ ...caseForm, category: e.target.value as EnterpriseCase['category'] })}
                  className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]"
                >
                  {['IT & Access', 'HR & Onboarding', 'Finance & Billing', 'Compliance & Risk', 'Data & BI', 'Customer Ops', 'Infrastructure'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={caseForm.requesterEmployeeId}
                  onChange={(e) => setCaseForm({ ...caseForm, requesterEmployeeId: e.target.value })}
                  className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]"
                >
                  {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.fullName}</option>)}
                </select>
                <select
                  value={caseForm.assignedAgentId}
                  onChange={(e) => setCaseForm({ ...caseForm, assignedAgentId: e.target.value })}
                  className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]"
                >
                  {agents.map((ag) => <option key={ag.id} value={ag.id}>{ag.name}</option>)}
                </select>
              </div>
              <textarea
                rows={2}
                value={caseForm.description}
                onChange={(e) => setCaseForm({ ...caseForm, description: e.target.value })}
                placeholder="Describe business context, constraints, and desired outcome"
                className="w-full px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]"
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  value={caseForm.secretNote}
                  onChange={(e) => setCaseForm({ ...caseForm, secretNote: e.target.value })}
                  placeholder="Optional encrypted sensitive note (AES-256-GCM)"
                  className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]"
                />
                <input
                  type="password"
                  value={caseForm.passphrase}
                  onChange={(e) => setCaseForm({ ...caseForm, passphrase: e.target.value })}
                  placeholder="Encryption passphrase (min 8 chars)"
                  className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCaseForm(false)} className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md">Cancel</button>
                <button type="submit" className="px-4 py-1.5 text-xs text-white bg-blue-600 rounded-md">{editingCase ? 'Save changes' : 'Create case'}</button>
              </div>
            </form>
          )}

          {cases
            .filter((c) => !search || `${c.title} ${c.category} ${c.requesterName} ${c.assignedAgentName}`.toLowerCase().includes(search.toLowerCase()))
            .map((item) => (
              <div key={item.id} className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</h3>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {item.id} · {item.category} · {item.priority} priority · Requester: {item.requesterName} · Agent: {item.assignedAgentName} · {formatRelativeTime(item.updatedAt)}
                    </div>
                  </div>
                  <StatusText status={item.status} />
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{item.description}</p>
                {item.encryptedPayloadEnvelope && (
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs">
                    <span className="flex items-center gap-1.5 font-mono text-emerald-800 dark:text-emerald-300 truncate">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      {decryptedText[item.id] ? decryptedText[item.id] : maskEnvelope(item.encryptedPayloadEnvelope)}
                    </span>
                    {!decryptedText[item.id] && (
                      <button
                        type="button"
                        onClick={() => setDecryptTarget({ id: item.id, envelope: item.encryptedPayloadEnvelope! })}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                      >
                        Unlock
                      </button>
                    )}
                  </div>
                )}
                {item.aiActionPlan && (
                  <pre className="text-xs whitespace-pre-wrap font-sans p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1117] text-slate-700 dark:text-slate-300">
                    {item.aiActionPlan}
                  </pre>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={triagingId === item.id}
                      onClick={() => void handleRunCaseTriage(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Sparkles className="w-3 h-3" />
                      {triagingId === item.id ? 'Running AI triage…' : 'Run AI triage'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCase(item);
                        setCaseForm({
                          title: item.title,
                          category: item.category,
                          priority: item.priority,
                          status: item.status,
                          description: item.description,
                          requesterEmployeeId: item.requesterEmployeeId,
                          assignedAgentId: item.assignedAgentId,
                          secretNote: '',
                          passphrase: '',
                        });
                        setShowCaseForm(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md"
                    >
                      <Edit3 className="w-3 h-3" />
                      Edit
                    </button>
                    {item.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => onSaveCase({ ...item, status: 'resolved', updatedAt: new Date().toISOString() })}
                        className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        Mark resolved
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCase(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* EMPLOYEES TAB */}
      {tab === 'employees' && (
        <div className="space-y-4">
          {showEmpForm && (
            <form onSubmit={(e) => void submitEmployee(e)} className="p-5 bg-white dark:bg-[#10151E] border border-blue-500/50 rounded-lg space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input required value={empForm.fullName} onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })} placeholder="Full name" className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
                <input required type="email" value={empForm.email} onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })} placeholder="employee@company.com" className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
                <input value={empForm.title} onChange={(e) => setEmpForm({ ...empForm, title: e.target.value })} placeholder="Job title" className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
                <select value={empForm.departmentId} onChange={(e) => setEmpForm({ ...empForm, departmentId: e.target.value })} className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]">
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
                <select value={empForm.role} onChange={(e) => setEmpForm({ ...empForm, role: e.target.value as UserRole })} className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]">
                  {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <select value={empForm.status} onChange={(e) => setEmpForm({ ...empForm, status: e.target.value as EmployeeRecord['status'] })} className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]">
                  {['active', 'onboarding', 'on_leave', 'suspended', 'offboarded'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input value={empForm.hrNote} onChange={(e) => setEmpForm({ ...empForm, hrNote: e.target.value })} placeholder="Optional encrypted HR / access note" className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
                <input type="password" value={empForm.passphrase} onChange={(e) => setEmpForm({ ...empForm, passphrase: e.target.value })} placeholder="AES-256-GCM passphrase (min 8 chars)" className="px-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowEmpForm(false)} className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md">Cancel</button>
                <button type="submit" className="px-4 py-1.5 text-xs text-white bg-blue-600 rounded-md">{editingEmp ? 'Update employee' : 'Save employee'}</button>
              </div>
            </form>
          )}
          <div className="bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800/80">
                    <th className="py-3 px-4 font-medium">Employee</th>
                    <th className="py-3 px-3 font-medium">Department</th>
                    <th className="py-3 px-3 font-medium">Role</th>
                    <th className="py-3 px-3 font-medium">Vault Note</th>
                    <th className="py-3 px-3 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {employees
                    .filter((emp) => !search || `${emp.fullName} ${emp.email} ${emp.departmentName} ${emp.title}`.toLowerCase().includes(search.toLowerCase()))
                    .map((emp) => (
                      <tr key={emp.id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{emp.fullName}</div>
                          <div className="text-[11px] text-slate-500">{emp.title} · {emp.email}</div>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{emp.departmentName}</td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{emp.role}</td>
                        <td className="py-3 px-3">
                          {emp.encryptedNotesEnvelope ? (
                            decryptedText[emp.id] ? (
                              <span className="text-emerald-700 dark:text-emerald-400">{decryptedText[emp.id]}</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setDecryptTarget({ id: emp.id, envelope: emp.encryptedNotesEnvelope! })}
                                className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                <Lock className="w-3 h-3" />
                                Decrypt note
                              </button>
                            )
                          ) : (
                            <span className="text-slate-400">None</span>
                          )}
                        </td>
                        <td className="py-3 px-3"><StatusText status={emp.status === 'onboarding' ? 'pending' : emp.status} /></td>
                        <td className="py-3 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEmp(emp);
                              setEmpForm({
                                fullName: emp.fullName,
                                email: emp.email,
                                departmentId: emp.departmentId,
                                title: emp.title,
                                managerName: emp.managerName,
                                location: emp.location,
                                role: emp.role,
                                status: emp.status,
                                hrNote: '',
                                passphrase: '',
                              });
                              setShowEmpForm(true);
                            }}
                            className="text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEmployee(emp.id)}
                            className="text-slate-400 hover:text-red-600"
                            aria-label={`Delete ${emp.fullName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* DEPARTMENTS TAB */}
      {tab === 'departments' && (
        <div className="space-y-4">
          {showDeptForm && (
            <form onSubmit={submitDepartment} className="p-5 bg-white dark:bg-[#10151E] border border-blue-500/50 rounded-lg grid grid-cols-1 md:grid-cols-3 gap-3">
              <input required value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} placeholder="Department name" className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
              <input value={deptForm.leadName} onChange={(e) => setDeptForm({ ...deptForm, leadName: e.target.value })} placeholder="Department lead" className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
              <input value={deptForm.kpiTarget} onChange={(e) => setDeptForm({ ...deptForm, kpiTarget: e.target.value })} placeholder="Quarterly KPI target" className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
              <input type="number" value={deptForm.headcount} onChange={(e) => setDeptForm({ ...deptForm, headcount: Number(e.target.value) })} placeholder="Headcount" className="px-3 py-2 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
              <input type="number" value={deptForm.monthlyBudgetUsd} onChange={(e) => setDeptForm({ ...deptForm, monthlyBudgetUsd: Number(e.target.value) })} placeholder="Monthly budget USD" className="px-3 py-2 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowDeptForm(false)} className="px-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-md">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs text-white bg-blue-600 rounded-md">Save</button>
              </div>
            </form>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {departments.map((d) => {
              const pct = d.monthlyBudgetUsd > 0 ? Math.round((d.spentBudgetUsd / d.monthlyBudgetUsd) * 100) : 0;
              return (
                <div key={d.id} className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">{d.name}</h3>
                      <div className="text-xs text-slate-500 mt-0.5">Lead: {d.leadName} · {d.headcount} members</div>
                    </div>
                    <button type="button" onClick={() => onDeleteDepartment(d.id)} className="text-slate-400 hover:text-red-600">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">KPI Target: {d.kpiTarget}</div>
                  <div>
                    <div className="flex justify-between text-[11px] font-mono tabular-nums mb-1">
                      <span className="text-slate-500">Monthly budget</span>
                      <span>${d.spentBudgetUsd.toLocaleString()} / ${d.monthlyBudgetUsd.toLocaleString()} ({pct}%)</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-blue-600 rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* POLICIES TAB */}
      {tab === 'policies' && (
        <div className="space-y-4">
          {showPolicyForm && (
            <form onSubmit={submitPolicy} className="p-5 bg-white dark:bg-[#10151E] border border-blue-500/50 rounded-lg space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input required value={policyForm.name} onChange={(e) => setPolicyForm({ ...policyForm, name: e.target.value })} placeholder="Policy name" className="md:col-span-2 px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
                <select value={policyForm.scope} onChange={(e) => setPolicyForm({ ...policyForm, scope: e.target.value as EnterprisePolicy['scope'] })} className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]">
                  {['all', 'agents', 'servers', 'mcp', 'finance', 'hr', 'data'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <select value={policyForm.enforcement} onChange={(e) => setPolicyForm({ ...policyForm, enforcement: e.target.value as EnterprisePolicy['enforcement'] })} className="px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]">
                  <option value="require_approval">Require approval</option>
                  <option value="block">Block immediately</option>
                  <option value="encrypt_required">Require encryption</option>
                  <option value="audit_only">Audit only</option>
                </select>
              </div>
              <input value={policyForm.conditionSummary} onChange={(e) => setPolicyForm({ ...policyForm, conditionSummary: e.target.value })} placeholder="Rule condition & governance statement" className="w-full px-3 py-2 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117]" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowPolicyForm(false)} className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md">Cancel</button>
                <button type="submit" className="px-4 py-1.5 text-xs text-white bg-blue-600 rounded-md">Save policy</button>
              </div>
            </form>
          )}
          <div className="space-y-3">
            {policies.map((pol) => (
              <div key={pol.id} className="p-4 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">{pol.name}</span>
                    <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {pol.scope} · {pol.enforcement}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{pol.conditionSummary}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSavePolicy({ ...pol, enabled: !pol.enabled, updatedAt: new Date().toISOString() })}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {pol.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button type="button" onClick={() => onDeletePolicy(pol.id)} className="text-slate-400 hover:text-red-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
