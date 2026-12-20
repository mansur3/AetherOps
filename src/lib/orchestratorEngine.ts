import type {
  AgentDefinition,
  ServerNode,
  WorkflowNode,
  WorkflowTemplate,
} from '../types/platform.ts';

export interface OrchestrationStage {
  stageIndex: number;
  parallel: boolean;
  nodes: WorkflowNode[];
}

export interface DAGPlanResult {
  valid: boolean;
  errors: string[];
  stages: OrchestrationStage[];
  orderedNodeIds: string[];
}

/**
 * Validates a multi-agent workflow DAG, detects cycles and missing dependencies,
 * and groups independent nodes into parallel execution stages.
 */
export function compileWorkflowDAG(workflow: WorkflowTemplate): DAGPlanResult {
  const errors: string[] = [];
  const nodeMap = new Map<string, WorkflowNode>();

  if (!workflow.nodes || workflow.nodes.length === 0) {
    return {
      valid: false,
      errors: ['Workflow must contain at least one step node.'],
      stages: [],
      orderedNodeIds: [],
    };
  }

  for (const node of workflow.nodes) {
    if (nodeMap.has(node.id)) {
      errors.push(`Duplicate node ID detected: '${node.id}'.`);
    }
    nodeMap.set(node.id, node);
  }

  // Validate dependency links
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const node of workflow.nodes) {
    inDegree.set(node.id, 0);
    dependents.set(node.id, []);
  }

  for (const node of workflow.nodes) {
    const uniqueDeps = Array.from(new Set(node.dependsOn || []));
    for (const depId of uniqueDeps) {
      if (depId === node.id) {
        errors.push(`Node '${node.id}' cannot depend on itself.`);
        continue;
      }
      if (!nodeMap.has(depId)) {
        errors.push(`Node '${node.id}' references missing dependency '${depId}'.`);
        continue;
      }
      dependents.get(depId)!.push(node.id);
      inDegree.set(node.id, (inDegree.get(node.id) || 0) + 1);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors, stages: [], orderedNodeIds: [] };
  }

  // Kahn's topological layering into stages
  const stages: OrchestrationStage[] = [];
  const orderedNodeIds: string[] = [];
  let ready = workflow.nodes.filter((n) => (inDegree.get(n.id) || 0) === 0);
  let stageIndex = 0;

  while (ready.length > 0) {
    const isParallelStage =
      ready.length > 1 &&
      (workflow.mode === 'parallel' || ready.some((n) => n.stepType === 'parallel'));

    if (isParallelStage) {
      stages.push({ stageIndex, parallel: true, nodes: [...ready] });
      stageIndex++;
    } else if (ready.length > 1) {
      for (const n of ready) {
        stages.push({ stageIndex, parallel: false, nodes: [n] });
        stageIndex++;
      }
    } else {
      stages.push({ stageIndex, parallel: false, nodes: [ready[0]] });
      stageIndex++;
    }

    const nextReady: WorkflowNode[] = [];
    for (const current of ready) {
      orderedNodeIds.push(current.id);
      for (const depNodeId of dependents.get(current.id) || []) {
        const remaining = (inDegree.get(depNodeId) || 1) - 1;
        inDegree.set(depNodeId, remaining);
        if (remaining === 0) {
          const nextNode = nodeMap.get(depNodeId);
          if (nextNode) nextReady.push(nextNode);
        }
      }
    }
    ready = nextReady;
  }

  if (orderedNodeIds.length !== workflow.nodes.length) {
    return {
      valid: false,
      errors: ['Circular dependency detected in workflow graph.'],
      stages: [],
      orderedNodeIds: [],
    };
  }

  return {
    valid: true,
    errors: [],
    stages,
    orderedNodeIds,
  };
}

/**
 * Selects the best execution server node based on health, concurrency headroom,
 * required runtime, RAM requirement, and optional agent server pinning.
 */
export function selectOptimalServer(
  servers: ServerNode[],
  options: {
    requiredRuntime?: string;
    estimatedRamMb?: number;
    preferredServerIds?: string[];
    preferredOs?: 'linux' | 'windows';
  } = {}
): { server: ServerNode | null; reason: string } {
  const { requiredRuntime, estimatedRamMb = 96, preferredServerIds = [], preferredOs } = options;
  const minHeadroom = 128;

  const eligible = servers.filter((srv) => {
    if (srv.status === 'offline') return false;
    if (srv.activeJobs >= srv.maxConcurrentJobs) return false;
    if (preferredOs && srv.os !== preferredOs) return false;
    if (requiredRuntime && !srv.allowedRuntimes.includes(requiredRuntime)) return false;
    if (srv.preflight.ramAvailableMb - minHeadroom < estimatedRamMb) return false;
    return true;
  });

  if (eligible.length === 0) {
    return {
      server: null,
      reason: `No online server has >= ${estimatedRamMb + minHeadroom} MB RAM headroom and open concurrency slot${requiredRuntime ? ` for runtime '${requiredRuntime}'` : ''}.`,
    };
  }

  // Score: pinned server bonus + healthy bonus + free RAM ratio
  eligible.sort((a, b) => {
    const aScore =
      (preferredServerIds.includes(a.id) ? 500 : 0) +
      (a.status === 'healthy' ? 200 : a.status === 'pending_probe' ? 50 : 0) +
      (a.preflight.ramAvailableMb - a.activeJobs * 512) / 100;
    const bScore =
      (preferredServerIds.includes(b.id) ? 500 : 0) +
      (b.status === 'healthy' ? 200 : b.status === 'pending_probe' ? 50 : 0) +
      (b.preflight.ramAvailableMb - b.activeJobs * 512) / 100;
    return bScore - aScore;
  });

  const chosen = eligible[0];
  return {
    server: chosen,
    reason: preferredServerIds.includes(chosen.id)
      ? `Routed to pinned node '${chosen.name}' (${chosen.preflight.ramAvailableMb} MB free).`
      : `Selected optimal node '${chosen.name}' (${chosen.preflight.ramAvailableMb} MB free, ${chosen.activeJobs}/${chosen.maxConcurrentJobs} active).`,
  };
}

/**
 * Checks whether a supervisor delegation chain respects depth limits and cycle rules.
 */
export function evaluateAgentDelegation(
  supervisor: AgentDefinition,
  targetAgentId: string,
  chain: string[],
  maxDepth = 3
): { allowed: boolean; reason: string } {
  if (chain.length >= maxDepth) {
    return {
      allowed: false,
      reason: `Maximum delegation depth (${maxDepth}) reached.`,
    };
  }
  if (chain.includes(targetAgentId)) {
    return {
      allowed: false,
      reason: `Circular delegation detected for agent '${targetAgentId}'.`,
    };
  }
  if (supervisor.delegationAllowed === false) {
    return {
      allowed: false,
      reason: `Agent '${supervisor.name}' is not permitted to delegate to sub-agents.`,
    };
  }
  if (
    supervisor.delegateAgentIds &&
    supervisor.delegateAgentIds.length > 0 &&
    !supervisor.delegateAgentIds.includes(targetAgentId)
  ) {
    return {
      allowed: false,
      reason: `Agent '${supervisor.name}' is not authorized to invoke '${targetAgentId}'.`,
    };
  }
  return { allowed: true, reason: 'Delegation permitted within policy.' };
}
