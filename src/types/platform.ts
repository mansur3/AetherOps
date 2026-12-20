export type UserRole =
  | 'Super Administrator'
  | 'Organisation Administrator'
  | 'Developer'
  | 'Data Analyst'
  | 'Agent Operator'
  | 'Read-only User';

export type NavSectionId =
  | 'overview'
  | 'chatbot'
  | 'agents'
  | 'marketplace'
  | 'workflows'
  | 'providers'
  | 'tools'
  | 'mcp'
  | 'servers'
  | 'executions'
  | 'knowledge'
  | 'sources'
  | 'rag-playground'
  | 'analytics'
  | 'powerbi'
  | 'artifacts'
  | 'enterprise'
  | 'approvals'
  | 'audit'
  | 'usage'
  | 'users'
  | 'settings';

export type ChatMode =
  | 'auto'
  | 'chat'
  | 'rag'
  | 'single-agent'
  | 'multi-agent'
  | 'code'
  | 'analytics'
  | 'powerbi';

export type ExecutionStatus =
  | 'planning'
  | 'waiting_for_approval'
  | 'running'
  | 'waiting_for_agent'
  | 'validating'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'queued'
  | 'rejected';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical' | 'blocked';

export type AgentArchetype =
  | 'supervisor'
  | 'worker'
  | 'mcp-specialist'
  | 'rag-researcher'
  | 'code-executor'
  | 'data-analyst'
  | 'business-ops'
  | 'hr-employee-ops'
  | 'approval-guard'
  | 'custom';

export type MCPTransport =
  | 'streamable-http'
  | 'sse'
  | 'stdio'
  | 'websocket'
  | 'rest-api'
  | 'graphql'
  | 'grpc'
  | 'postgresql'
  | 'mysql'
  | 'mssql'
  | 'mongodb'
  | 'redis'
  | 'ssh-sftp'
  | 's3-blob'
  | 'webhook'
  | 'slack-teams'
  | 'powerbi-rest'
  | 'jira-servicenow'
  | 'erp-sap';

export interface WorkspaceUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  workspace: string;
  lastActive: string;
  mfaEnabled: boolean;
  status: 'active' | 'invited' | 'suspended';
}

export interface LLMProvider {
  id: string;
  name: string;
  providerType: 'google' | 'openai' | 'anthropic' | 'ollama' | 'openai-compatible';
  endpoint: string;
  defaultModel: string;
  models: string[];
  enabled: boolean;
  configuredViaEnv: string;
  status: 'connected' | 'needs_credentials' | 'disabled';
  monthlyBudgetUsd: number;
  currentSpendUsd: number;
  timeoutSec: number;
  maxRetries: number;
  tokenCount30d: number;
  avgLatencyMs: number;
  isCustom?: boolean;
}

export interface AgentDefinition {
  id: string;
  name: string;
  slug: string;
  agentType?: AgentArchetype;
  category:
    | 'Orchestration'
    | 'Research'
    | 'Engineering'
    | 'Data & BI'
    | 'Knowledge'
    | 'Security & QA'
    | 'Operations'
    | 'Custom';
  description: string;
  systemInstructions: string;
  modelId: string;
  providerId: string;
  tools: string[];
  mcpServerIds?: string[];
  assignedServerIds?: string[];
  knowledgeBaseIds: string[];
  memoryMode: 'stateless' | 'session' | 'workspace';
  temperature?: number;
  topP?: number;
  delegationAllowed?: boolean;
  delegateAgentIds?: string[];
  encryptedConfig?: boolean;
  encryptedNotesEnvelope?: string;
  maxExecutionSeconds: number;
  maxIterations: number;
  tokenBudget: number;
  resourceProfile: 'lightweight' | 'standard' | 'compute';
  permissionProfile: 'read-only' | 'sandboxed-exec' | 'data-analyst' | 'privileged-gated';
  requiresApprovalForHighRisk: boolean;
  outputFormat: 'markdown' | 'json' | 'report' | 'code';
  status: 'active' | 'inactive' | 'archived';
  version: number;
  isPredefined: boolean;
  totalRuns: number;
  successRate: number;
  updatedAt: string;
}

export interface ToolDefinition {
  id: string;
  name: string;
  category: 'Web' | 'Filesystem' | 'Execution' | 'Data' | 'RAG' | 'Power BI' | 'Reporting' | 'MCP' | 'Enterprise';
  description: string;
  executionType: 'gateway' | 'sandbox' | 'api' | 'internal' | 'mcp';
  endpointRef?: string;
  mcpServerId?: string;
  inputSchemaSummary: string;
  outputSchemaSummary: string;
  permissionRequired: UserRole;
  timeoutSec: number;
  maxRamMb: number;
  requiresApproval: boolean;
  enabled: boolean;
  callsCount: number;
  isCustom?: boolean;
}

export interface MCPServerConfig {
  id: string;
  name: string;
  description: string;
  transport: MCPTransport;
  endpoint: string;
  authType: 'none' | 'bearer-env' | 'oauth2-ref' | 'api-key-env' | 'mtls-cert-ref' | 'ssh-key-ref';
  credentialEnvRef: string;
  workspace: string;
  status: 'connected' | 'needs_credentials' | 'offline' | 'disabled';
  enabled: boolean;
  timeoutSec: number;
  retryCount: number;
  allowlistedHost: string;
  encryptedMetadataEnvelope?: string;
  discoveredTools: Array<{
    name: string;
    description: string;
    riskLevel: 'low' | 'medium' | 'high';
    requiresApproval: boolean;
  }>;
  lastProbedAt?: string;
  latencyMs?: number;
  tags: string[];
}

export interface EmployeeRecord {
  id: string;
  fullName: string;
  email: string;
  departmentId: string;
  departmentName: string;
  title: string;
  managerName: string;
  location: string;
  role: UserRole;
  status: 'active' | 'onboarding' | 'on_leave' | 'suspended' | 'offboarded';
  assignedAgentIds: string[];
  encryptedNotesEnvelope?: string;
  joinedAt: string;
}

export interface EnterpriseCase {
  id: string;
  title: string;
  category: 'IT & Access' | 'HR & Onboarding' | 'Finance & Billing' | 'Compliance & Risk' | 'Data & BI' | 'Customer Ops' | 'Infrastructure';
  description: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'in_progress' | 'waiting_for_approval' | 'resolved' | 'closed';
  requesterEmployeeId: string;
  requesterName: string;
  assignedAgentId: string;
  assignedAgentName: string;
  linkedWorkflowId?: string;
  linkedServerId?: string;
  encryptedPayloadEnvelope?: string;
  aiActionPlan?: string;
  approvalId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentRecord {
  id: string;
  name: string;
  leadName: string;
  headcount: number;
  monthlyBudgetUsd: number;
  spentBudgetUsd: number;
  kpiTarget: string;
  assignedAgentIds: string[];
  status: 'active' | 'restructuring' | 'archived';
}

export interface EnterprisePolicy {
  id: string;
  name: string;
  scope: 'all' | 'agents' | 'servers' | 'mcp' | 'finance' | 'hr' | 'data';
  conditionSummary: string;
  enforcement: 'require_approval' | 'block' | 'encrypt_required' | 'audit_only';
  thresholdValue?: string;
  enabled: boolean;
  updatedAt: string;
}

export interface ServerPreflight {
  osVersion: string;
  kernel: string;
  cpuCores: number;
  ramTotalMb: number;
  ramAvailableMb: number;
  diskTotalGb: number;
  diskAvailableGb: number;
  pythonVersion: string;
  nodeVersion: string;
  gitAvailable: boolean;
  dockerAvailable: boolean;
  isolationMode: 'rootless-docker' | 'restricted-subprocess';
  workerVersion: string;
  networkPolicy: 'deny-by-default' | 'allowlist';
  lastCheckedAt: string;
}

export interface ServerNode {
  id: string;
  name: string;
  environment: 'production' | 'staging' | 'sandbox' | 'development';
  os: 'linux' | 'windows';
  host: string;
  sshPort: number;
  username: string;
  authType: 'ssh-key-ref' | 'worker-token-ref';
  credentialRef: string;
  workspace: string;
  tags: string[];
  allowedRuntimes: string[];
  maxConcurrentJobs: number;
  activeJobs: number;
  status: 'healthy' | 'degraded' | 'offline' | 'pending_probe';
  cpuLoadPct: number;
  ramUsedMb: number;
  preflight: ServerPreflight;
  allowlistedHosts: string[];
}

export interface ExecutionArtifact {
  id: string;
  name: string;
  type: 'report' | 'csv' | 'json' | 'python' | 'sql' | 'dax' | 'powerquery-m' | 'log';
  sizeBytes: number;
  createdByAgent: string;
  jobId?: string;
  createdAt: string;
  content: string;
}

export interface ExecutionJob {
  id: string;
  agentId: string;
  agentName: string;
  serverId: string;
  serverName: string;
  runtime: 'python' | 'bash' | 'node' | 'sql' | 'git' | 'analysis';
  command: string;
  riskLevel: RiskLevel;
  policyNotes: string[];
  status: ExecutionStatus;
  exitCode?: number;
  stdout: string;
  stderr: string;
  ramPeakMb?: number;
  durationMs?: number;
  startedAt: string;
  completedAt?: string;
  artifactIds: string[];
}

export interface ApprovalRequest {
  id: string;
  jobId?: string;
  agentName: string;
  title: string;
  operationType:
    | 'file_deletion'
    | 'system_config'
    | 'package_install'
    | 'network_egress'
    | 'database_write'
    | 'external_publish'
    | 'sensitive_data'
    | 'command_execution';
  riskLevel: 'medium' | 'high' | 'critical';
  targetResource: string;
  proposedCommand: string;
  policyReason: string;
  requestedBy: string;
  requestedAt: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface KnowledgeBase {
  id: string;
  name: string;
  workspace: string;
  description: string;
  chunkSize: number;
  chunkOverlap: number;
  chunkingStrategy: 'recursive' | 'semantic';
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  allowedRoles: UserRole[];
  documentCount: number;
  chunkCount: number;
  embeddingModel: string;
  lastIndexedAt: string;
  status: 'active' | 'indexing' | 'error';
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  knowledgeBaseId: string;
  documentTitle: string;
  sourceUrl?: string;
  sectionTitle: string;
  pageNumber: number;
  content: string;
  contentHash: string;
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  allowedRoles: UserRole[];
  embedding?: number[];
}

export interface KnowledgeDocument {
  id: string;
  knowledgeBaseId: string;
  title: string;
  fileType: string;
  source: string;
  version: number;
  contentHash: string;
  sizeBytes: number;
  chunkCount: number;
  classification: 'public' | 'internal' | 'confidential' | 'restricted';
  allowedRoles: UserRole[];
  uploadedBy: string;
  uploadedAt: string;
  status: 'indexed' | 'duplicate_skipped' | 'flagged_injection' | 'failed';
  injectionWarnings: string[];
}

export interface DataSourceConnector {
  id: string;
  name: string;
  type:
    | 'github'
    | 'gitlab'
    | 'huggingface'
    | 'kaggle'
    | 'arxiv'
    | 'wikipedia'
    | 'website'
    | 'rest-api'
    | 'graphql'
    | 'postgresql'
    | 'mysql'
    | 's3'
    | 'sharepoint'
    | 'gdrive';
  endpoint: string;
  schedule: 'manual' | 'hourly' | 'daily' | 'weekly';
  rateLimitRpm: number;
  respectRobotsTxt: boolean;
  status: 'connected' | 'needs_credentials' | 'paused';
  lastSyncAt: string;
  recordsSynced: number;
  allowlistedDomain: string;
}

export interface WorkflowNode {
  id: string;
  agentId: string;
  agentName: string;
  stepType: 'supervisor' | 'sequential' | 'parallel' | 'conditional' | 'approval-gate' | 'validator';
  objective: string;
  requiresApproval: boolean;
  dependsOn: string[];
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  mode: 'sequential' | 'parallel' | 'conditional';
  status: 'active' | 'draft';
  lastRunAt?: string;
  nodes: WorkflowNode[];
}

export interface ChatStepTrace {
  id: string;
  agentName: string;
  action: string;
  status: ExecutionStatus;
  summary: string;
  durationMs: number;
}

export interface CitationItem {
  chunkId: string;
  documentTitle: string;
  sectionTitle: string;
  pageNumber: number;
  score: number;
  excerpt: string;
  sourceType: 'knowledge_base' | 'external' | 'general_knowledge';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  mode?: ChatMode;
  agentName?: string;
  modelId?: string;
  status?: ExecutionStatus;
  steps?: ChatStepTrace[];
  citations?: CitationItem[];
  sourceAttribution?: 'retrieved_documents' | 'hybrid_rag_llm' | 'general_llm_knowledge';
  approvalId?: string;
  artifactIds?: string[];
  error?: string;
  promptInjectionFlag?: boolean;
}

export interface ConversationThread {
  id: string;
  title: string;
  mode: ChatMode;
  agentId: string;
  modelId: string;
  knowledgeBaseId: string;
  serverId: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface PowerBIWorkspaceItem {
  id: string;
  name: string;
  capacityType: 'Pro' | 'Premium Per User' | 'Fabric F64';
  region: string;
  reportsCount: number;
  datasetsCount: number;
}

export interface PowerBIDataset {
  id: string;
  workspaceId: string;
  name: string;
  tables: Array<{
    name: string;
    rowCount: number;
    columns: Array<{ name: string; dataType: string; description: string }>;
  }>;
  lastRefreshAt: string;
  lastRefreshStatus: 'Completed' | 'Failed' | 'InProgress' | 'Scheduled';
  nextScheduledRefresh: string;
  measures: Array<{ name: string; expression: string; format: string }>;
}

export interface PowerBIReportItem {
  id: string;
  workspaceId: string;
  datasetId: string;
  name: string;
  pages: number;
  lastModifiedAt: string;
  embedReady: boolean;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: UserRole | 'System';
  category: 'auth' | 'agent' | 'execution' | 'approval' | 'rag' | 'powerbi' | 'llm' | 'security';
  action: string;
  target: string;
  severity: 'info' | 'warning' | 'high' | 'critical';
  outcome: 'success' | 'blocked' | 'pending' | 'failed';
  details: string;
}

export interface UsageDailyPoint {
  date: string;
  tokens: number;
  costUsd: number;
  jobs: number;
  ragQueries: number;
}

export interface ColumnProfile {
  name: string;
  inferredType: 'number' | 'string' | 'boolean' | 'date' | 'mixed';
  totalCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  stdDev?: number;
  topValues: Array<{ value: string; count: number }>;
}

export interface DatasetProfile {
  name: string;
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  memoryEstimateKb: number;
  headers: string[];
  rows: Record<string, string>[];
  columns: ColumnProfile[];
}
