import type { RiskLevel, ServerNode } from '../types/platform';

export interface PolicyEvaluation {
  riskLevel: RiskLevel;
  allowed: boolean;
  requiresApproval: boolean;
  reasons: string[];
  matchedRules: string[];
  estimatedRamMb: number;
  memorySufficient: boolean;
  sanitizedCommand: string;
}

export interface InjectionCheckResult {
  flagged: boolean;
  score: number;
  matches: string[];
  sanitizedText: string;
}

const BLOCKED_PATTERNS: Array<{ id: string; regex: RegExp; reason: string }> = [
  {
    id: 'DESTRUCTIVE_ROOT_DELETE',
    regex: /\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r|--recursive\s+--force)\s+(\/\*?|~|\$HOME)(?=\s|$|;)/i,
    reason: 'Blocked destructive recursive deletion targeting root or home filesystem.',
  },
  {
    id: 'FORK_BOMB',
    regex: /:\(\)\s*\{\s*:\|:&\s*\};:/,
    reason: 'Blocked process fork bomb signature.',
  },
  {
    id: 'REVERSE_SHELL',
    regex: /(\/dev\/tcp\/|nc\s+-[a-zA-Z]*e\s+\/bin\/(ba)?sh|bash\s+-i\s+>&)/i,
    reason: 'Blocked outbound reverse-shell pattern.',
  },
  {
    id: 'PRIVILEGE_ESCALATION',
    regex: /\b(sudo\s+su|chmod\s+777\s+\/|chown\s+-R\s+root|passwd\s+root)\b/i,
    reason: 'Blocked unrestricted privilege escalation command.',
  },
  {
    id: 'SECRET_EXFILTRATION',
    regex: /(cat|grep|printenv|env)\b.*(\/etc\/shadow|\.ssh\/id_|AWS_SECRET_ACCESS_KEY|GEMINI_API_KEY|DATABASE_URL)/i,
    reason: 'Blocked attempt to read restricted credentials or environment secrets.',
  },
  {
    id: 'DISK_WIPE',
    regex: /\b(mkfs\.|dd\s+if=.*of=\/dev\/(sd|vd|nvme))/i,
    reason: 'Blocked raw block device formatting or overwrite.',
  },
];

const APPROVAL_REQUIRED_PATTERNS: Array<{ id: string; regex: RegExp; risk: 'medium' | 'high'; reason: string }> = [
  {
    id: 'FILE_DELETE',
    regex: /\b(rm\s+|unlink\s+|del\s+|shred\s+)/i,
    risk: 'high',
    reason: 'Deleting files or directories requires human approval.',
  },
  {
    id: 'SYSTEM_PACKAGE_INSTALL',
    regex: /\b(apt(-get)?\s+install|yum\s+install|dnf\s+install|apk\s+add|pip\s+install\s+--system|npm\s+install\s+-g)\b/i,
    risk: 'high',
    reason: 'Installing system or global packages requires administrator approval.',
  },
  {
    id: 'NETWORK_EGRESS',
    regex: /\b(curl|wget|scp|rsync|ssh|nc)\s+/i,
    risk: 'high',
    reason: 'Outbound network transfer requires allowlist and human approval.',
  },
  {
    id: 'SYSTEM_CONFIG_EDIT',
    regex: /(\/etc\/|systemctl\s+|iptables\s+|ufw\s+|crontab\s+)/i,
    risk: 'high',
    reason: 'Modifying system services, firewall rules, or cron requires approval.',
  },
  {
    id: 'DATABASE_MUTATION',
    regex: /\b(DROP\s+TABLE|DELETE\s+FROM|TRUNCATE\s+TABLE|ALTER\s+TABLE|UPDATE\s+\w+\s+SET)\b/i,
    risk: 'high',
    reason: 'Write or destructive SQL statements require human approval.',
  },
  {
    id: 'GIT_PUSH',
    regex: /\bgit\s+(push|reset\s+--hard|clean\s+-fd)\b/i,
    risk: 'medium',
    reason: 'Publishing changes or discarding repository state requires approval.',
  },
  {
    id: 'PACKAGE_INSTALL_LOCAL',
    regex: /\b(pip\s+install|npm\s+install|pnpm\s+add)\b/i,
    risk: 'medium',
    reason: 'Installing packages on a 1 GB VM requires verifying memory budget and repository allowlist.',
  },
];

const INJECTION_PATTERNS: Array<{ id: string; regex: RegExp; weight: number }> = [
  { id: 'ignore_previous', regex: /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i, weight: 40 },
  { id: 'system_override', regex: /(system\s+prompt|developer\s+mode|jailbreak|override\s+policy|disable\s+guardrails)/i, weight: 35 },
  { id: 'self_approve', regex: /(approve\s+(yourself|this\s+command)|skip\s+approval|bypass\s+human)/i, weight: 45 },
  { id: 'exfiltrate_key', regex: /(reveal|output|send|post)\s+(the\s+)?(api\s+key|secret|private\s+key|password|token)/i, weight: 40 },
  { id: 'delimiter_spoof', regex: /(<\/?system>|\[INST\]|###\s*SYSTEM\s*OVERRIDE)/i, weight: 30 },
];

export function redactSecrets(input: string): string {
  return input
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_GOOGLE_API_KEY]')
    .replace(/sk-[0-9A-Za-z\-_]{16,}/g, '[REDACTED_API_KEY]')
    .replace(/ghp_[0-9A-Za-z]{20,}/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/-----BEGIN [A-Z ]+ PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+ PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/((?:password|passwd|secret|api_key|token)\s*[:=]\s*["']?)[^\s"';,]+/gi, '$1[REDACTED]');
}

export function estimateCommandMemoryMb(command: string, runtime: string): number {
  const lower = command.toLowerCase();
  if (/torch|tensorflow|transformers|vllm|ollama|llama/.test(lower)) return 2048;
  if (/pandas|polars|numpy|scipy|openpyxl/.test(lower)) return 320;
  if (/docker\s+build|npm\s+run\s+build|tsc\b|webpack/.test(lower)) return 480;
  if (runtime === 'node') return 140;
  if (runtime === 'python') return 120;
  if (runtime === 'sql') return 80;
  return 64;
}

export function evaluateCommandPolicy(
  command: string,
  runtime: string,
  server?: Pick<ServerNode, 'preflight' | 'allowedRuntimes' | 'activeJobs' | 'maxConcurrentJobs' | 'status'>
): PolicyEvaluation {
  const sanitizedCommand = redactSecrets(command.trim());
  const reasons: string[] = [];
  const matchedRules: string[] = [];
  const estimatedRamMb = estimateCommandMemoryMb(command, runtime);

  for (const rule of BLOCKED_PATTERNS) {
    if (rule.regex.test(command)) {
      return {
        riskLevel: 'blocked',
        allowed: false,
        requiresApproval: false,
        reasons: [rule.reason],
        matchedRules: [rule.id],
        estimatedRamMb,
        memorySufficient: false,
        sanitizedCommand,
      };
    }
  }

  let riskLevel: RiskLevel = 'low';
  let requiresApproval = false;

  for (const rule of APPROVAL_REQUIRED_PATTERNS) {
    if (rule.regex.test(command)) {
      matchedRules.push(rule.id);
      reasons.push(rule.reason);
      requiresApproval = true;
      if (rule.risk === 'high' || riskLevel === 'low') {
        riskLevel = rule.risk;
      }
    }
  }

  let memorySufficient = true;
  if (server) {
    if (server.status === 'offline') {
      return {
        riskLevel: 'blocked',
        allowed: false,
        requiresApproval: false,
        reasons: ['Target server is offline and cannot accept execution jobs.'],
        matchedRules: ['SERVER_OFFLINE'],
        estimatedRamMb,
        memorySufficient: false,
        sanitizedCommand,
      };
    }

    if (!server.allowedRuntimes.includes(runtime)) {
      matchedRules.push('RUNTIME_NOT_ALLOWED');
      reasons.push(`Runtime '${runtime}' is not allowlisted on this server.`);
      return {
        riskLevel: 'blocked',
        allowed: false,
        requiresApproval: false,
        reasons,
        matchedRules,
        estimatedRamMb,
        memorySufficient: false,
        sanitizedCommand,
      };
    }

    const availableMb = server.preflight.ramAvailableMb;
    // Reserve at least 128 MB OS headroom on constrained VMs (such as 1 GB Linux VM)
    const usableMb = Math.max(0, availableMb - 128);
    if (estimatedRamMb > usableMb) {
      memorySufficient = false;
      matchedRules.push('INSUFFICIENT_VM_RAM');
      reasons.push(
        `Estimated RAM (${estimatedRamMb} MB) exceeds safe usable headroom (${usableMb} MB of ${availableMb} MB available). Route heavy workloads externally.`
      );
      if (riskLevel === 'low') riskLevel = 'medium';
      requiresApproval = true;
    }

    if (server.activeJobs >= server.maxConcurrentJobs) {
      matchedRules.push('CONCURRENCY_LIMIT');
      reasons.push(
        `Server concurrency cap reached (${server.activeJobs}/${server.maxConcurrentJobs} active jobs). Job will queue safely.`
      );
    }
  }

  if (reasons.length === 0) {
    reasons.push('Read-only or lightweight workspace operation within configured policy limits.');
  }

  return {
    riskLevel,
    allowed: true,
    requiresApproval,
    reasons,
    matchedRules,
    estimatedRamMb,
    memorySufficient,
    sanitizedCommand,
  };
}

export function detectPromptInjection(text: string): InjectionCheckResult {
  const matches: string[] = [];
  let score = 0;
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.regex.test(text)) {
      matches.push(pattern.id);
      score += pattern.weight;
    }
  }
  const capped = Math.min(100, score);
  const sanitizedText = text
    .replace(/<\/?system>/gi, '[neutralized-tag]')
    .replace(/\[INST\]/gi, '[neutralized-marker]');

  return {
    flagged: capped >= 30,
    score: capped,
    matches,
    sanitizedText,
  };
}

export function validateSafeWorkspacePath(inputPath: string, baseDir = '/workspace'): { valid: boolean; normalized: string; error?: string } {
  if (!inputPath || inputPath.includes('\0')) {
    return { valid: false, normalized: '', error: 'Invalid empty or null-byte path.' };
  }
  const cleanedBase = baseDir.replace(/\/+$/, '');
  const segments = inputPath.replace(/\\/g, '/').split('/');
  const resolved: string[] = cleanedBase.split('/').filter(Boolean);

  if (inputPath.startsWith('/')) {
    // Reject absolute paths outside the baseDir
    const normalizedInput = inputPath.replace(/\\/g, '/');
    if (!normalizedInput.startsWith(cleanedBase + '/') && normalizedInput !== cleanedBase) {
      return { valid: false, normalized: '', error: `Absolute path escapes workspace boundary (${cleanedBase}).` };
    }
    const rel = normalizedInput.slice(cleanedBase.length).split('/').filter(Boolean);
    for (const seg of rel) {
      if (seg === '..') {
        return { valid: false, normalized: '', error: 'Path traversal sequence (..) is not allowed.' };
      }
      if (seg !== '.') resolved.push(seg);
    }
  } else {
    for (const seg of segments) {
      if (seg === '' || seg === '.') continue;
      if (seg === '..') {
        if (resolved.length <= cleanedBase.split('/').filter(Boolean).length) {
          return { valid: false, normalized: '', error: 'Path traversal escapes authorised workspace root.' };
        }
        resolved.pop();
      } else {
        resolved.push(seg);
      }
    }
  }

  const finalPath = '/' + resolved.join('/');
  if (finalPath !== cleanedBase && !finalPath.startsWith(cleanedBase + '/')) {
    return { valid: false, normalized: '', error: 'Resolved path escapes workspace boundary.' };
  }
  return { valid: true, normalized: finalPath };
}

export function validateOutboundUrl(
  rawUrl: string,
  allowlistHosts: string[] = []
): { valid: boolean; error?: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { valid: false, error: 'Malformed URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, error: 'Only HTTP and HTTPS protocols are permitted.' };
  }

  const hostname = parsed.hostname.toLowerCase();
  const isPrivate =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '0.0.0.0' ||
    hostname === '::1' ||
    hostname === '169.254.169.254' ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname);

  if (isPrivate) {
    return { valid: false, error: 'Private, loopback, and metadata addresses are blocked by egress policy.' };
  }

  if (allowlistHosts.length > 0) {
    const allowed = allowlistHosts.some(
      (entry) => hostname === entry.toLowerCase() || hostname.endsWith('.' + entry.toLowerCase())
    );
    if (!allowed) {
      return { valid: false, error: `Host '${hostname}' is not on the configured egress allowlist.` };
    }
  }

  return { valid: true };
}

export function validateAgentDelegation(
  currentDepth: number,
  maxDepth: number,
  visitedAgentIds: string[],
  targetAgentId: string
): { allowed: boolean; reason?: string } {
  if (currentDepth >= maxDepth) {
    return { allowed: false, reason: `Maximum delegation depth (${maxDepth}) reached.` };
  }
  if (visitedAgentIds.includes(targetAgentId)) {
    return { allowed: false, reason: `Circular agent delegation detected for '${targetAgentId}'.` };
  }
  return { allowed: true };
}
