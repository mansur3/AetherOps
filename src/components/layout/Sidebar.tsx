import React from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  BookOpen,
  Building2,
  Cpu,
  Database,
  FileText,
  FolderArchive,
  GitBranch,
  KeyRound,
  LayoutDashboard,
  MessageSquare,
  Network,
  Plug,
  ScrollText,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { NavSectionId } from '../../types/platform';
import { cn } from '../../lib/utils';

interface NavItem {
  id: NavSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Core',
    items: [
      { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
      { id: 'chatbot', label: 'AI Chatbot', icon: MessageSquare },
    ],
  },
  {
    title: 'Agents & Models',
    items: [
      { id: 'agents', label: 'Agent Studio', icon: Bot },
      { id: 'marketplace', label: 'Agent Marketplace', icon: Store },
      { id: 'workflows', label: 'Workflow Builder', icon: GitBranch },
      { id: 'providers', label: 'LLM Providers', icon: Cpu },
      { id: 'tools', label: 'Tool Registry', icon: Wrench },
      { id: 'mcp', label: 'MCP & Connectors', icon: Network },
    ],
  },
  {
    title: 'Compute & Data',
    items: [
      { id: 'servers', label: 'Server Management', icon: Server },
      { id: 'executions', label: 'Execution Monitor', icon: Activity },
      { id: 'knowledge', label: 'Knowledge Bases', icon: BookOpen },
      { id: 'sources', label: 'Data Sources', icon: Plug },
      { id: 'rag-playground', label: 'RAG Playground', icon: Sparkles },
      { id: 'analytics', label: 'Data Analytics', icon: BarChart3 },
      { id: 'powerbi', label: 'Power BI', icon: Database },
      { id: 'artifacts', label: 'Files & Artifacts', icon: FolderArchive },
    ],
  },
  {
    title: 'Governance',
    items: [
      { id: 'enterprise', label: 'Enterprise Ops', icon: Building2 },
      { id: 'approvals', label: 'Approval Centre', icon: ShieldCheck },
      { id: 'audit', label: 'Audit Logs', icon: ScrollText },
      { id: 'usage', label: 'Usage & Billing', icon: FileText },
      { id: 'users', label: 'User Management', icon: Users },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const NAV_LABELS: Record<NavSectionId, { title: string; group: string }> = {
  overview: { title: 'Overview Dashboard', group: 'Core' },
  chatbot: { title: 'AI Chatbot', group: 'Core' },
  agents: { title: 'Agent Studio', group: 'Agents & Models' },
  marketplace: { title: 'Agent Marketplace', group: 'Agents & Models' },
  workflows: { title: 'Workflow Builder', group: 'Agents & Models' },
  providers: { title: 'LLM Providers', group: 'Agents & Models' },
  tools: { title: 'Tool Registry', group: 'Agents & Models' },
  mcp: { title: 'MCP & Connectors', group: 'Agents & Models' },
  servers: { title: 'Server Management', group: 'Compute & Data' },
  executions: { title: 'Execution Monitor', group: 'Compute & Data' },
  knowledge: { title: 'Knowledge Bases', group: 'Compute & Data' },
  sources: { title: 'Data Sources', group: 'Compute & Data' },
  'rag-playground': { title: 'RAG Playground', group: 'Compute & Data' },
  analytics: { title: 'Data Analytics', group: 'Compute & Data' },
  powerbi: { title: 'Power BI', group: 'Compute & Data' },
  artifacts: { title: 'Files & Artifacts', group: 'Compute & Data' },
  enterprise: { title: 'Enterprise Ops', group: 'Governance' },
  approvals: { title: 'Approval Centre', group: 'Governance' },
  audit: { title: 'Audit Logs', group: 'Governance' },
  usage: { title: 'Usage & Billing', group: 'Governance' },
  users: { title: 'User Management', group: 'Governance' },
  settings: { title: 'Settings', group: 'Governance' },
};

export function Sidebar({
  active,
  onSelect,
  pendingApprovals,
  mobileOpen,
  onCloseMobile,
}: {
  active: NavSectionId;
  onSelect: (id: NavSectionId) => void;
  pendingApprovals: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const navContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0D1117] border-r border-slate-200 dark:border-slate-800/80 w-64 select-none">
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelect('overview');
            onCloseMobile();
          }}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap flex items-center gap-2"
        >
          <span className="w-6 h-6 rounded bg-blue-600 text-white inline-flex items-center justify-center text-xs font-bold">
            A
          </span>
          <span>AetherOps</span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2.5 space-y-3" aria-label="Platform navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <div className="px-2.5 mb-1 text-[10px] font-semibold tracking-wide text-slate-500 dark:text-slate-500">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = active === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[12.5px] font-medium transition-colors whitespace-nowrap text-left',
                      isActive
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/12 dark:text-blue-400'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0 opacity-80" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'approvals' && pendingApprovals > 0 && (
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-400 shrink-0 ml-2">
                        {pendingApprovals}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 shrink-0">
        <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
          <KeyRound className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Core Operations</span>
        </div>
        <div className="text-[11px] mt-0.5 truncate">ops-vm-01 · 1 GB RAM worker</div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{navContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={onCloseMobile} aria-hidden="true" />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
