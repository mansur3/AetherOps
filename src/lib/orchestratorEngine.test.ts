import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compileWorkflowDAG,
  evaluateAgentDelegation,
  selectOptimalServer,
} from './orchestratorEngine.ts';
import type { AgentDefinition, ServerNode, WorkflowTemplate } from '../types/platform.ts';

function makeServer(overrides: Partial<ServerNode>): ServerNode {
  return {
    id: 'srv-1',
    name: 'ops-vm-01',
    environment: 'sandbox',
    os: 'linux',
    host: '10.0.0.10',
    sshPort: 22,
    username: 'worker',
    authType: 'worker-token-ref',
    credentialRef: 'secret://srv-1',
    workspace: 'Core',
    tags: [],
    allowedRuntimes: ['python', 'bash', 'sql'],
    maxConcurrentJobs: 1,
    activeJobs: 0,
    status: 'healthy',
    cpuLoadPct: 10,
    ramUsedMb: 468,
    allowlistedHosts: [],
    preflight: {
      osVersion: 'Ubuntu 24.04',
      kernel: '6.8',
      cpuCores: 1,
      ramTotalMb: 1024,
      ramAvailableMb: 556,
      diskTotalGb: 20,
      diskAvailableGb: 13,
      pythonVersion: '3.12',
      nodeVersion: '22',
      gitAvailable: true,
      dockerAvailable: false,
      isolationMode: 'restricted-subprocess',
      workerVersion: '1.2',
      networkPolicy: 'deny-by-default',
      lastCheckedAt: new Date().toISOString(),
    },
    ...overrides,
  };
}

test('compiles parallel multi-agent workflow DAG into batched stages', () => {
  const wf: WorkflowTemplate = {
    id: 'wf-p',
    name: 'Parallel Audit',
    description: 'test',
    mode: 'parallel',
    status: 'active',
    nodes: [
      { id: 'n1', agentId: 'a1', agentName: 'Supervisor', stepType: 'supervisor', objective: 'plan', requiresApproval: false, dependsOn: [] },
      { id: 'n2', agentId: 'a2', agentName: 'RAG', stepType: 'parallel', objective: 'research', requiresApproval: false, dependsOn: ['n1'] },
      { id: 'n3', agentId: 'a3', agentName: 'Analyst', stepType: 'parallel', objective: 'analyze', requiresApproval: false, dependsOn: ['n1'] },
      { id: 'n4', agentId: 'a4', agentName: 'Guard', stepType: 'approval-gate', objective: 'approve', requiresApproval: true, dependsOn: ['n2', 'n3'] },
    ],
  };

  const plan = compileWorkflowDAG(wf);
  assert.equal(plan.valid, true);
  assert.equal(plan.stages.length, 3);
  assert.equal(plan.stages[1].parallel, true);
  assert.equal(plan.stages[1].nodes.length, 2);
  assert.deepEqual(plan.stages[2].nodes.map((n) => n.id), ['n4']);
});

test('detects circular dependencies in workflow DAG', () => {
  const wf: WorkflowTemplate = {
    id: 'wf-cycle',
    name: 'Cycle',
    description: 'bad',
    mode: 'sequential',
    status: 'draft',
    nodes: [
      { id: 'a', agentId: 'a1', agentName: 'A', stepType: 'sequential', objective: 'x', requiresApproval: false, dependsOn: ['b'] },
      { id: 'b', agentId: 'a2', agentName: 'B', stepType: 'sequential', objective: 'y', requiresApproval: false, dependsOn: ['a'] },
    ],
  };
  const plan = compileWorkflowDAG(wf);
  assert.equal(plan.valid, false);
  assert.ok(plan.errors[0].toLowerCase().includes('circular'));
});

test('selects optimal server honoring RAM headroom and pinning', () => {
  const smallVm = makeServer({ id: 'small', name: 'ops-vm-01' });
  const bigVm = makeServer({
    id: 'big',
    name: 'analytics-02',
    maxConcurrentJobs: 4,
    preflight: { ...smallVm.preflight, ramTotalMb: 8192, ramAvailableMb: 5300 },
  });

  const heavy = selectOptimalServer([smallVm, bigVm], { estimatedRamMb: 1024 });
  assert.equal(heavy.server?.id, 'big');

  const pinned = selectOptimalServer([smallVm, bigVm], { estimatedRamMb: 128, preferredServerIds: ['small'] });
  assert.equal(pinned.server?.id, 'small');
});

test('enforces delegation depth, cycles, and allowlists', () => {
  const sup = {
    id: 'sup',
    name: 'Supervisor',
    delegationAllowed: true,
    delegateAgentIds: ['worker-a'],
  } as AgentDefinition;

  assert.equal(evaluateAgentDelegation(sup, 'worker-a', ['sup']).allowed, true);
  assert.equal(evaluateAgentDelegation(sup, 'worker-b', ['sup']).allowed, false);
  assert.equal(evaluateAgentDelegation(sup, 'worker-a', ['sup', 'worker-a']).allowed, false);
  assert.equal(evaluateAgentDelegation(sup, 'worker-a', ['a', 'b', 'c'], 3).allowed, false);
});
