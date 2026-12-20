import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './firebase';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { AuthGate } from './components/auth/AuthGate';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { OverviewView } from './components/views/OverviewView';
import { ChatbotView } from './components/views/ChatbotView';
import { AgentsView } from './components/views/AgentsView';
import { InfrastructureView } from './components/views/InfrastructureView';
import { McpConnectorsView } from './components/views/McpConnectorsView';
import { EnterpriseOpsView } from './components/views/EnterpriseOpsView';
import { KnowledgeView } from './components/views/KnowledgeView';
import { AnalyticsBiView } from './components/views/AnalyticsBiView';
import { GovernanceView } from './components/views/GovernanceView';
import {
  INITIAL_AGENTS,
  INITIAL_APPROVALS,
  INITIAL_ARTIFACTS,
  INITIAL_AUDIT_EVENTS,
  INITIAL_CHUNKS,
  INITIAL_CONVERSATIONS,
  INITIAL_DATA_SOURCES,
  INITIAL_DEPARTMENTS,
  INITIAL_DOCUMENTS,
  INITIAL_EMPLOYEES,
  INITIAL_ENTERPRISE_CASES,
  INITIAL_ENTERPRISE_POLICIES,
  INITIAL_JOBS,
  INITIAL_KNOWLEDGE_BASES,
  INITIAL_MCP_SERVERS,
  INITIAL_POWERBI_DATASETS,
  INITIAL_POWERBI_REPORTS,
  INITIAL_POWERBI_WORKSPACES,
  INITIAL_PROVIDERS,
  INITIAL_SERVERS,
  INITIAL_TOOLS,
  INITIAL_USAGE_SERIES,
  INITIAL_USERS,
  INITIAL_WORKFLOWS,
} from './lib/seedData';
import type {
  AgentDefinition,
  ApprovalRequest,
  AuditEvent,
  ConversationThread,
  DataSourceConnector,
  DepartmentRecord,
  DocumentChunk,
  EmployeeRecord,
  EnterpriseCase,
  EnterprisePolicy,
  ExecutionArtifact,
  ExecutionJob,
  KnowledgeBase,
  KnowledgeDocument,
  LLMProvider,
  MCPServerConfig,
  NavSectionId,
  ServerNode,
  ToolDefinition,
  UserRole,
  WorkflowTemplate,
  WorkspaceUser,
} from './types/platform';
import { makeId } from './lib/utils';

const SUPER_ADMIN_EMAIL = 'mansurdewan26@gmail.com';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [toast, setToast] = useState<string | null>(null);
  const [presetAgentId, setPresetAgentId] = useState<string | null>(null);

  // Firebase Auth gate state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profileRole, setProfileRole] = useState<UserRole>('Read-only User');

  // Platform workspace state (synced to Firestore for verified authenticated sessions)
  const [users, setUsers] = useState<WorkspaceUser[]>(INITIAL_USERS);
  const [providers, setProviders] = useState<LLMProvider[]>(INITIAL_PROVIDERS);
  const [tools, setTools] = useState<ToolDefinition[]>(INITIAL_TOOLS);
  const [mcpServers, setMcpServers] = useState<MCPServerConfig[]>(INITIAL_MCP_SERVERS);
  const [agents, setAgents] = useState<AgentDefinition[]>(INITIAL_AGENTS);
  const [workflows, setWorkflows] = useState<WorkflowTemplate[]>(INITIAL_WORKFLOWS);
  const [servers, setServers] = useState<ServerNode[]>(INITIAL_SERVERS);
  const [jobs, setJobs] = useState<ExecutionJob[]>(INITIAL_JOBS);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>(INITIAL_APPROVALS);
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBase[]>(INITIAL_KNOWLEDGE_BASES);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>(INITIAL_DOCUMENTS);
  const [chunks, setChunks] = useState<DocumentChunk[]>(INITIAL_CHUNKS);
  const [dataSources, setDataSources] = useState<DataSourceConnector[]>(INITIAL_DATA_SOURCES);
  const [artifacts, setArtifacts] = useState<ExecutionArtifact[]>(INITIAL_ARTIFACTS);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>(INITIAL_AUDIT_EVENTS);
  const [conversations, setConversations] = useState<ConversationThread[]>(INITIAL_CONVERSATIONS);

  // Enterprise Operations state
  const [employees, setEmployees] = useState<EmployeeRecord[]>(INITIAL_EMPLOYEES);
  const [cases, setCases] = useState<EnterpriseCase[]>(INITIAL_ENTERPRISE_CASES);
  const [departments, setDepartments] = useState<DepartmentRecord[]>(INITIAL_DEPARTMENTS);
  const [policies, setPolicies] = useState<EnterprisePolicy[]>(INITIAL_ENTERPRISE_POLICIES);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3500);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const isSuperAdmin =
          user.emailVerified && user.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
        const fallbackRole: UserRole = isSuperAdmin ? 'Super Administrator' : 'Read-only User';
        setProfileRole(fallbackRole);
        if (user.emailVerified) {
          try {
            const userRef = doc(db, 'users', user.uid);
            const snap = await getDoc(userRef);
            if (!snap.exists()) {
              await setDoc(userRef, {
                uid: user.uid,
                email: (user.email || '').slice(0, 254),
                displayName: (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120),
                role: fallbackRole,
                workspaceId: 'core-ops',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } else {
              const data = snap.data();
              if (typeof data.role === 'string') {
                setProfileRole(isSuperAdmin ? 'Super Administrator' : (data.role as UserRole));
              }
            }
          } catch (err) {
            console.warn('Profile sync skipped:', err instanceof Error ? err.message : err);
          }
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const currentRole: UserRole = profileRole;
  const currentDisplayName = firebaseUser?.displayName || firebaseUser?.email?.split('@')[0] || 'User';
  const currentEmail = firebaseUser?.email || '';

  const logAudit = useCallback(
    (
      category: AuditEvent['category'],
      action: string,
      target: string,
      severity: AuditEvent['severity'],
      details: string,
      outcome: AuditEvent['outcome'] = 'success'
    ) => {
      const ev: AuditEvent = {
        id: makeId('aud'),
        timestamp: new Date().toISOString(),
        actor: currentDisplayName,
        actorRole: currentRole,
        category,
        action,
        target,
        severity,
        outcome,
        details,
      };
      setAuditEvents((prev) => [ev, ...prev]);

      if (firebaseUser?.uid && firebaseUser.emailVerified) {
        setDoc(doc(db, 'audit_events', ev.id), {
          id: ev.id,
          actorId: firebaseUser.uid,
          action: ev.action.slice(0, 120),
          target: ev.target.slice(0, 200),
          severity: ev.severity,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    },
    [currentDisplayName, currentRole, firebaseUser]
  );

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const user = await signInWithGoogle();
      if (!user.emailVerified) {
        await signOutUser();
        setAuthError('Please verify your email address before accessing AetherOps.');
        return;
      }
      showToast(`Signed in as ${user.email}`);
      logAudit('auth', 'user.signed_in', user.email || 'google', 'info', 'Authenticated via verified Google OAuth popup.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or blocked.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    try {
      await signOutUser();
      setActiveSection('overview');
      showToast('Signed out securely.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Loading & Mandatory Authentication Gate
  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#090C11] text-sm text-slate-500">
        Verifying session…
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <ErrorBoundary>
        <AuthGate
          loading={authLoading}
          error={authError}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onSignIn={() => void handleSignIn()}
        />
      </ErrorBoundary>
    );
  }

  const handleStopAllAgents = () => {
    let cancelled = 0;
    setJobs((prev) =>
      prev.map((j) => {
        if (j.status === 'running' || j.status === 'queued' || j.status === 'waiting_for_approval') {
          cancelled++;
          return { ...j, status: 'cancelled', completedAt: new Date().toISOString() };
        }
        return j;
      })
    );
    setApprovals((prev) =>
      prev.map((a) =>
        a.status === 'pending'
          ? { ...a, status: 'cancelled', decidedAt: new Date().toISOString(), decidedBy: currentDisplayName }
          : a
      )
    );
    logAudit('security', 'emergency.stop_all_agents', 'all-workspaces', 'critical', `Emergency stop halted ${cancelled} active jobs.`);
    showToast(`Emergency stop triggered (${cancelled} jobs halted).`);
  };

  const handleSaveAgent = (agent: AgentDefinition) => {
    setAgents((prev) => {
      const exists = prev.some((a) => a.id === agent.id);
      return exists ? prev.map((a) => (a.id === agent.id ? agent : a)) : [agent, ...prev];
    });
    logAudit('agent', 'agent.saved', agent.name, 'info', `Saved ${agent.agentType || 'agent'} v${agent.version} (${agent.modelId}).`);
    showToast(`Saved ${agent.name} (v${agent.version}).`);

    if (firebaseUser.uid && firebaseUser.emailVerified) {
      setDoc(doc(db, 'agents', agent.id), {
        id: agent.id,
        ownerId: firebaseUser.uid,
        workspaceId: 'core-ops',
        name: agent.name.slice(0, 100),
        category: agent.category.slice(0, 60),
        description: agent.description.slice(0, 600),
        systemInstructions: agent.systemInstructions.slice(0, 8000),
        modelId: agent.modelId.slice(0, 80),
        status: agent.status,
        maxIterations: agent.maxIterations,
        maxExecutionSeconds: agent.maxExecutionSeconds,
        tokenBudget: agent.tokenBudget,
        requiresApprovalForHighRisk: agent.requiresApprovalForHighRisk,
        version: agent.version,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        try {
          handleFirestoreError(err, OperationType.WRITE, `agents/${agent.id}`);
        } catch {
          // Non-blocking sync warning
        }
      });
    }
  };

  const handleDeleteAgent = (id: string) => {
    const target = agents.find((a) => a.id === id);
    setAgents((prev) => prev.filter((a) => a.id !== id));
    if (target) {
      logAudit('agent', 'agent.deleted', target.name, 'warning', 'Removed custom agent.');
      showToast(`Deleted ${target.name}.`);
    }
    if (firebaseUser.uid && firebaseUser.emailVerified) {
      deleteDoc(doc(db, 'agents', id)).catch(() => {});
    }
  };

  const handleDuplicateAgent = (agent: AgentDefinition) => {
    handleSaveAgent({
      ...agent,
      id: makeId('agent'),
      name: `${agent.name} (Copy)`,
      slug: `${agent.slug}-copy`,
      isPredefined: false,
      version: 1,
      totalRuns: 0,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleAgentStatus = (id: string) => {
    setAgents((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, status: a.status === 'active' ? 'inactive' : 'active', updatedAt: new Date().toISOString() } : a
      )
    );
  };

  const handleDecideApproval = (id: string, status: 'approved' | 'rejected') => {
    const target = approvals.find((a) => a.id === id);
    if (!target || target.status !== 'pending') return;

    setApprovals((prev) =>
      prev.map((a) =>
        a.id === id ? { ...a, status, decidedBy: currentDisplayName, decidedAt: new Date().toISOString() } : a
      )
    );

    if (target.jobId) {
      setJobs((prev) =>
        prev.map((j) =>
          j.id === target.jobId
            ? {
                ...j,
                status: status === 'approved' ? 'completed' : 'rejected',
                exitCode: status === 'approved' ? 0 : 125,
                stdout:
                  status === 'approved'
                    ? `[operator-approved] Released by ${currentDisplayName}. Attach remote worker daemon for live execution.`
                    : '',
                stderr: status === 'rejected' ? `Rejected by ${currentDisplayName}.` : '',
                completedAt: new Date().toISOString(),
              }
            : j
        )
      );
    }

    logAudit(
      'approval',
      `approval.${status}`,
      `${id} / ${target.title}`,
      status === 'approved' ? 'warning' : 'info',
      `${currentDisplayName} ${status} high-risk operation.`,
      status === 'approved' ? 'success' : 'blocked'
    );
    showToast(`Request ${id} ${status}.`);

    if (firebaseUser.uid && firebaseUser.emailVerified) {
      updateDoc(doc(db, 'approvals', id), {
        status,
        decidedBy: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const handleCreateApproval = (apr: ApprovalRequest) => {
    setApprovals((prev) => [apr, ...prev]);
    logAudit('approval', 'approval.requested', apr.title, 'high', apr.policyReason, 'pending');
  };

  const handleSaveArtifact = (art: ExecutionArtifact) => {
    setArtifacts((prev) => [art, ...prev]);
    logAudit('powerbi', 'artifact.created', art.name, 'info', `Saved artifact generated by ${art.createdByAgent}.`);
    showToast(`Saved artifact "${art.name}".`);
  };

  const pendingApprovalsCount = approvals.filter((a) => a.status === 'pending').length;

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-[#090C11] dark:text-slate-100">
        <Sidebar
          active={activeSection}
          onSelect={(sec) => {
            setActiveSection(sec);
            if (sec !== 'chatbot') setPresetAgentId(null);
          }}
          pendingApprovals={pendingApprovalsCount}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0">
          <TopBar
            activeSection={activeSection}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onStopAllAgents={handleStopAllAgents}
            userEmail={currentEmail}
            userDisplayName={currentDisplayName}
            userRole={currentRole}
            authLoading={authLoading}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
            isSignedIn={Boolean(firebaseUser)}
          />

          <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
            {activeSection === 'overview' && (
              <OverviewView
                agents={agents}
                servers={servers}
                approvals={approvals}
                jobs={jobs}
                knowledgeBases={knowledgeBases}
                usageSeries={INITIAL_USAGE_SERIES}
                auditEvents={auditEvents}
                onNavigate={setActiveSection}
                onDecideApproval={handleDecideApproval}
              />
            )}

            {activeSection === 'chatbot' && (
              <ChatbotView
                conversations={conversations}
                onUpdateConversations={setConversations}
                agents={agents}
                knowledgeBases={knowledgeBases}
                chunks={chunks}
                servers={servers}
                approvals={approvals}
                userRole={currentRole}
                onCreateApproval={handleCreateApproval}
                onDecideApproval={handleDecideApproval}
                onLogAudit={(cat, act, tgt, sev, det) => logAudit(cat, act, tgt, sev, det)}
                presetAgentId={presetAgentId}
              />
            )}

            {(activeSection === 'agents' || activeSection === 'marketplace' || activeSection === 'workflows') && (
              <AgentsView
                mode={activeSection}
                agents={agents}
                providers={providers}
                tools={tools}
                mcpServers={mcpServers}
                servers={servers}
                knowledgeBases={knowledgeBases}
                workflows={workflows}
                onSaveAgent={handleSaveAgent}
                onDeleteAgent={handleDeleteAgent}
                onDuplicateAgent={handleDuplicateAgent}
                onToggleAgentStatus={handleToggleAgentStatus}
                onTestAgent={(agentId) => {
                  setPresetAgentId(agentId);
                  setActiveSection('chatbot');
                }}
                onAddWorkflow={(wf) => {
                  setWorkflows((prev) => {
                    const exists = prev.some((w) => w.id === wf.id);
                    return exists ? prev.map((w) => (w.id === wf.id ? wf : w)) : [wf, ...prev];
                  });
                  logAudit('agent', 'workflow.saved', wf.name, 'info', `Saved ${wf.mode} DAG (${wf.nodes.length} nodes).`);
                  showToast(`Workflow "${wf.name}" saved.`);
                  if (firebaseUser.emailVerified) {
                    setDoc(doc(db, 'workflows', wf.id), {
                      id: wf.id,
                      ownerId: firebaseUser.uid,
                      name: wf.name.slice(0, 120),
                      mode: wf.mode,
                      status: wf.status,
                      nodeCount: wf.nodes.length,
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    }).catch(() => {});
                  }
                }}
                onDeleteWorkflow={(id) => {
                  setWorkflows((prev) => prev.filter((w) => w.id !== id));
                  logAudit('agent', 'workflow.deleted', id, 'warning', 'Deleted workflow DAG.');
                  showToast('Workflow removed.');
                }}
                onSaveArtifact={handleSaveArtifact}
                onCreateApproval={handleCreateApproval}
              />
            )}

            {activeSection === 'mcp' && (
              <McpConnectorsView
                mcpServers={mcpServers}
                onSaveMcp={(srv) => {
                  setMcpServers((prev) => {
                    const exists = prev.some((m) => m.id === srv.id);
                    return exists ? prev.map((m) => (m.id === srv.id ? srv : m)) : [srv, ...prev];
                  });
                  logAudit('execution', 'mcp.saved', srv.name, 'info', `Saved ${srv.transport} connector (${srv.allowlistedHost}).`);
                  showToast(`Saved MCP connector "${srv.name}".`);
                  if (firebaseUser.emailVerified) {
                    setDoc(doc(db, 'mcp_servers', srv.id), {
                      id: srv.id,
                      ownerId: firebaseUser.uid,
                      name: srv.name.slice(0, 120),
                      transport: srv.transport,
                      allowlistedHost: srv.allowlistedHost.slice(0, 255),
                      status: srv.status,
                      enabled: srv.enabled,
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    }).catch(() => {});
                  }
                }}
                onDeleteMcp={(id) => {
                  setMcpServers((prev) => prev.filter((m) => m.id !== id));
                  logAudit('execution', 'mcp.deleted', id, 'warning', 'Removed MCP connector.');
                  showToast('MCP connector removed.');
                }}
                onToggleMcp={(id) => {
                  setMcpServers((prev) => prev.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m)));
                }}
              />
            )}

            {(activeSection === 'providers' ||
              activeSection === 'tools' ||
              activeSection === 'servers' ||
              activeSection === 'executions') && (
              <InfrastructureView
                mode={activeSection}
                providers={providers}
                tools={tools}
                servers={servers}
                jobs={jobs}
                agents={agents}
                onToggleProvider={(id) => {
                  setProviders((prev) =>
                    prev.map((p) =>
                      p.id === id
                        ? {
                            ...p,
                            enabled: !p.enabled,
                            status: !p.enabled
                              ? p.id === 'prov-google'
                                ? 'connected'
                                : 'needs_credentials'
                              : 'disabled',
                          }
                        : p
                    )
                  );
                }}
                onSaveProvider={(prov) => {
                  setProviders((prev) => {
                    const exists = prev.some((p) => p.id === prov.id);
                    return exists ? prev.map((p) => (p.id === prov.id ? prov : p)) : [...prev, prov];
                  });
                  logAudit('llm', 'provider.saved', prov.name, 'info', `Configured provider ${prov.endpoint}.`);
                  showToast(`Saved provider "${prov.name}".`);
                }}
                onDeleteProvider={(id) => {
                  setProviders((prev) => prev.filter((p) => p.id !== id));
                  showToast('Custom provider deleted.');
                }}
                onToggleTool={(id) => {
                  setTools((prev) => prev.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t)));
                }}
                onToggleToolApproval={(id) => {
                  setTools((prev) =>
                    prev.map((t) => (t.id === id ? { ...t, requiresApproval: !t.requiresApproval } : t))
                  );
                }}
                onSaveTool={(tool) => {
                  setTools((prev) => [tool, ...prev]);
                  logAudit('agent', 'tool.created', tool.name, 'info', `Added custom ${tool.executionType} tool.`);
                  showToast(`Created tool "${tool.name}".`);
                }}
                onDeleteTool={(id) => {
                  setTools((prev) => prev.filter((t) => t.id !== id));
                  showToast('Custom tool removed.');
                }}
                onAddServer={(srv) => {
                  setServers((prev) => [...prev, srv]);
                  logAudit('execution', 'server.registered', srv.name, 'info', `Registered ${srv.os} node (${srv.preflight.ramTotalMb} MB RAM).`);
                  showToast(`Server ${srv.name} registered.`);
                }}
                onUpdateServer={(srv) => {
                  setServers((prev) => prev.map((s) => (s.id === srv.id ? srv : s)));
                  logAudit('execution', 'server.updated', srv.name, 'info', `Updated ${srv.os} node config.`);
                  showToast(`Updated ${srv.name}.`);
                }}
                onDeleteServer={(id) => {
                  const target = servers.find((s) => s.id === id);
                  setServers((prev) => prev.filter((s) => s.id !== id));
                  if (target) {
                    logAudit('execution', 'server.removed', target.name, 'warning', 'Server node removed from registry.');
                    showToast(`Removed ${target.name}.`);
                  }
                }}
                onSubmitJob={(job) => {
                  setJobs((prev) => [job, ...prev]);
                  logAudit(
                    'execution',
                    `job.${job.status}`,
                    `${job.serverName} / ${job.id}`,
                    job.status === 'failed' ? 'high' : 'info',
                    job.policyNotes.join(' '),
                    job.status === 'failed' ? 'blocked' : job.status === 'waiting_for_approval' ? 'pending' : 'success'
                  );
                }}
                onCancelJob={(id) => {
                  setJobs((prev) =>
                    prev.map((j) => (j.id === id ? { ...j, status: 'cancelled', completedAt: new Date().toISOString() } : j))
                  );
                  logAudit('execution', 'job.cancelled', id, 'warning', 'Cancelled by operator.');
                  showToast(`Cancelled job ${id}.`);
                }}
                onCreateApproval={handleCreateApproval}
              />
            )}

            {activeSection === 'enterprise' && (
              <EnterpriseOpsView
                employees={employees}
                cases={cases}
                departments={departments}
                policies={policies}
                agents={agents}
                onSaveEmployee={(emp) => {
                  setEmployees((prev) => {
                    const exists = prev.some((e) => e.id === emp.id);
                    return exists ? prev.map((e) => (e.id === emp.id ? emp : e)) : [emp, ...prev];
                  });
                  logAudit('auth', 'employee.saved', emp.email, 'info', `Updated employee ${emp.fullName} (${emp.status}).`);
                  showToast(`Saved employee "${emp.fullName}".`);
                  if (firebaseUser.emailVerified) {
                    setDoc(doc(db, 'employees', emp.id), {
                      id: emp.id,
                      ownerId: firebaseUser.uid,
                      fullName: emp.fullName.slice(0, 120),
                      email: emp.email.slice(0, 254),
                      departmentName: emp.departmentName.slice(0, 100),
                      status: emp.status,
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    }).catch(() => {});
                  }
                }}
                onDeleteEmployee={(id) => {
                  setEmployees((prev) => prev.filter((e) => e.id !== id));
                  showToast('Employee removed.');
                }}
                onSaveCase={(item) => {
                  setCases((prev) => {
                    const exists = prev.some((c) => c.id === item.id);
                    return exists ? prev.map((c) => (c.id === item.id ? item : c)) : [item, ...prev];
                  });
                  logAudit('agent', 'enterprise_case.saved', item.title, item.priority === 'critical' ? 'high' : 'info', `Case status: ${item.status}.`);
                  showToast(`Saved case "${item.title}".`);
                  if (firebaseUser.emailVerified) {
                    setDoc(doc(db, 'enterprise_cases', item.id), {
                      id: item.id,
                      ownerId: firebaseUser.uid,
                      title: item.title.slice(0, 180),
                      category: item.category.slice(0, 80),
                      priority: item.priority,
                      status: item.status,
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    }).catch(() => {});
                  }
                }}
                onDeleteCase={(id) => {
                  setCases((prev) => prev.filter((c) => c.id !== id));
                  showToast('Business case deleted.');
                }}
                onSaveDepartment={(dept) => {
                  setDepartments((prev) => {
                    const exists = prev.some((d) => d.id === dept.id);
                    return exists ? prev.map((d) => (d.id === dept.id ? dept : d)) : [...prev, dept];
                  });
                  showToast(`Saved department "${dept.name}".`);
                }}
                onDeleteDepartment={(id) => {
                  setDepartments((prev) => prev.filter((d) => d.id !== id));
                  showToast('Department removed.');
                }}
                onSavePolicy={(pol) => {
                  setPolicies((prev) => {
                    const exists = prev.some((p) => p.id === pol.id);
                    return exists ? prev.map((p) => (p.id === pol.id ? pol : p)) : [pol, ...prev];
                  });
                  logAudit('security', 'policy.saved', pol.name, 'warning', `Enforcement: ${pol.enforcement} (${pol.enabled ? 'enabled' : 'disabled'}).`);
                  showToast(`Saved policy "${pol.name}".`);
                }}
                onDeletePolicy={(id) => {
                  setPolicies((prev) => prev.filter((p) => p.id !== id));
                  showToast('Policy removed.');
                }}
                onCreateApproval={handleCreateApproval}
              />
            )}

            {(activeSection === 'knowledge' ||
              activeSection === 'sources' ||
              activeSection === 'rag-playground') && (
              <KnowledgeView
                mode={activeSection}
                knowledgeBases={knowledgeBases}
                documents={documents}
                chunks={chunks}
                dataSources={dataSources}
                onCreateKB={(kb) => {
                  setKnowledgeBases((prev) => [kb, ...prev]);
                  logAudit('rag', 'kb.created', kb.name, 'info', `Created ${kb.classification} KB (chunk ${kb.chunkSize}).`);
                  showToast(`Created knowledge base "${kb.name}".`);
                }}
                onAddDocument={(newDoc, newChunks) => {
                  setDocuments((prev) => [newDoc, ...prev]);
                  setChunks((prev) => [...newChunks, ...prev]);
                  setKnowledgeBases((prev) =>
                    prev.map((kb) =>
                      kb.id === newDoc.knowledgeBaseId
                        ? {
                            ...kb,
                            documentCount: kb.documentCount + 1,
                            chunkCount: kb.chunkCount + newChunks.length,
                            lastIndexedAt: new Date().toISOString(),
                          }
                        : kb
                    )
                  );
                  logAudit('rag', 'document.indexed', newDoc.title, newDoc.injectionWarnings.length ? 'high' : 'info', `Indexed ${newChunks.length} chunks.`);
                }}
                onDeleteDocument={(docId) => {
                  const target = documents.find((d) => d.id === docId);
                  if (!target) return;
                  setDocuments((prev) => prev.filter((d) => d.id !== docId));
                  setChunks((prev) => prev.filter((c) => c.documentId !== docId));
                  setKnowledgeBases((prev) =>
                    prev.map((kb) =>
                      kb.id === target.knowledgeBaseId
                        ? {
                            ...kb,
                            documentCount: Math.max(0, kb.documentCount - 1),
                            chunkCount: Math.max(0, kb.chunkCount - target.chunkCount),
                          }
                        : kb
                    )
                  );
                  logAudit('rag', 'document.deleted', target.title, 'warning', 'Deleted document and chunks.');
                  showToast(`Deleted "${target.title}".`);
                }}
                onToggleSource={(id) => {
                  setDataSources((prev) =>
                    prev.map((s) => (s.id === id ? { ...s, status: s.status === 'paused' ? 'connected' : 'paused' } : s))
                  );
                }}
              />
            )}

            {(activeSection === 'analytics' ||
              activeSection === 'powerbi' ||
              activeSection === 'artifacts') && (
              <AnalyticsBiView
                mode={activeSection}
                powerbiWorkspaces={INITIAL_POWERBI_WORKSPACES}
                powerbiDatasets={INITIAL_POWERBI_DATASETS}
                powerbiReports={INITIAL_POWERBI_REPORTS}
                artifacts={artifacts}
                onSaveArtifact={handleSaveArtifact}
                onCreateApproval={handleCreateApproval}
              />
            )}

            {(activeSection === 'approvals' ||
              activeSection === 'audit' ||
              activeSection === 'usage' ||
              activeSection === 'users' ||
              activeSection === 'settings') && (
              <GovernanceView
                mode={activeSection}
                approvals={approvals}
                auditEvents={auditEvents}
                usageSeries={INITIAL_USAGE_SERIES}
                providers={providers}
                users={users}
                onDecideApproval={handleDecideApproval}
                onInviteUser={(u) => {
                  setUsers((prev) => [...prev, u]);
                  logAudit('auth', 'user.invited', u.email, 'info', `Invited with role ${u.role}.`);
                  showToast(`Invited ${u.email}.`);
                }}
                onUpdateUserRole={(id, role) => {
                  const target = users.find((u) => u.id === id);
                  setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)));
                  if (target) {
                    logAudit('auth', 'user.role_updated', target.email, 'warning', `Role updated to ${role}.`);
                    showToast(`Updated ${target.name} to ${role}.`);
                  }
                }}
              />
            )}
          </main>
        </div>

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg"
          >
            {toast}
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
