import React from 'react';
import { cn } from '../../lib/utils';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Ban,
  PauseCircle,
  Loader2,
} from 'lucide-react';

export function SectionHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800/80 mb-6">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          {title}
        </h1>
        {description && (
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0 flex-wrap">{actions}</div>}
    </div>
  );
}

/**
 * Clean unboxed typographic status indicator (never static pill chips, never hue-only).
 */
export function StatusText({ status, className }: { status: string; className?: string }) {
  const s = status.toLowerCase();
  let color = 'text-slate-600 dark:text-slate-400';
  let Icon = Clock;
  let label = status.replace(/_/g, ' ');

  if (['healthy', 'active', 'connected', 'completed', 'approved', 'indexed', 'success'].includes(s)) {
    color = 'text-emerald-700 dark:text-emerald-400';
    Icon = CheckCircle2;
  } else if (['warning', 'degraded', 'pending', 'waiting_for_approval', 'medium', 'needs_credentials', 'draft', 'paused', 'invited', 'queued'].includes(s)) {
    color = 'text-amber-700 dark:text-amber-400';
    Icon = PauseCircle;
  } else if (['running', 'planning', 'validating', 'indexing', 'inprogress'].includes(s)) {
    color = 'text-blue-700 dark:text-blue-400';
    Icon = Loader2;
  } else if (['critical', 'high', 'failed', 'error', 'offline', 'rejected', 'flagged_injection'].includes(s)) {
    color = 'text-red-700 dark:text-red-400';
    Icon = s === 'critical' || s === 'high' ? ShieldAlert : AlertCircle;
  } else if (['blocked', 'cancelled', 'disabled', 'archived', 'inactive', 'suspended'].includes(s)) {
    color = 'text-slate-500 dark:text-slate-500';
    Icon = Ban;
  }

  label = label.charAt(0).toUpperCase() + label.slice(1);

  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap', color, className)}>
      <Icon className={cn('w-3.5 h-3.5 shrink-0', s === 'running' || s === 'planning' || s === 'indexing' ? 'animate-spin' : '')} />
      <span>{label}</span>
    </span>
  );
}

export function MetricTile({
  label,
  value,
  hint,
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-50 tabular-nums mt-1.5">
        {value}
      </div>
      {hint && <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{hint}</div>}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full h-full flex flex-col justify-start items-start text-left p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg hover:border-blue-500/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {content}
      </button>
    );
  }
  return (
    <div className="p-5 bg-white dark:bg-[#10151E] border border-slate-200 dark:border-slate-800/80 rounded-lg">
      {content}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50/50 dark:bg-[#10151E]/40">
      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/**
 * Safe lightweight Markdown renderer using React elements only (no raw HTML injection).
 */
export function SafeMarkdown({ content }: { content: string }) {
  const blocks = content.split(/(```[\s\S]*?```)/g);

  const renderCode = (text: string, keyPrefix: string) => {
    const codeParts = text.split(/(`[^`]+`)/g);
    return codeParts.map((cp, cIdx) => {
      if (cp.startsWith('`') && cp.endsWith('`')) {
        return (
          <code
            key={`${keyPrefix}-c-${cIdx}`}
            className="font-mono text-[12px] px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
          >
            {cp.slice(1, -1)}
          </code>
        );
      }
      return <React.Fragment key={`${keyPrefix}-t-${cIdx}`}>{cp}</React.Fragment>;
    });
  };

  const renderInline = (text: string, keyPrefix: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-slate-900 dark:text-slate-50">
            {renderCode(part.slice(2, -2), `${keyPrefix}-b-${idx}`)}
          </strong>
        );
      }
      return <React.Fragment key={`${keyPrefix}-seg-${idx}`}>{renderCode(part, `${keyPrefix}-seg-${idx}`)}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300 break-words">
      {blocks.map((block, bIdx) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const inner = block.slice(3, -3);
          const firstNl = inner.indexOf('\n');
          const lang = firstNl > 0 ? inner.slice(0, firstNl).trim() : '';
          const code = firstNl > 0 ? inner.slice(firstNl + 1) : inner;
          return (
            <div key={`code-${bIdx}`} className="rounded-md overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100">
              {lang && (
                <div className="px-3 py-1.5 text-[11px] font-mono text-slate-400 border-b border-slate-800 bg-slate-900/60">
                  {lang}
                </div>
              )}
              <pre className="p-3 overflow-x-auto text-xs font-mono leading-5">
                <code>{code.trimEnd()}</code>
              </pre>
            </div>
          );
        }

        const lines = block.split('\n');
        return (
          <div key={`txt-${bIdx}`} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={`sp-${lIdx}`} className="h-1" />;
              if (trimmed.startsWith('### ')) {
                return (
                  <h4 key={`h4-${lIdx}`} className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 pt-1">
                    {renderInline(trimmed.slice(4), `${bIdx}-${lIdx}`)}
                  </h4>
                );
              }
              if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
                return (
                  <h3 key={`h3-${lIdx}`} className="font-display text-base font-semibold text-slate-900 dark:text-slate-50 pt-1">
                    {renderInline(trimmed.replace(/^#{1,2}\s+/, ''), `${bIdx}-${lIdx}`)}
                  </h3>
                );
              }
              if (/^[-*]\s+/.test(trimmed)) {
                return (
                  <div key={`li-${lIdx}`} className="flex gap-2 pl-1">
                    <span className="text-slate-400 select-none">•</span>
                    <span>{renderInline(trimmed.slice(2), `${bIdx}-${lIdx}`)}</span>
                  </div>
                );
              }
              if (/^\d+\.\s+/.test(trimmed)) {
                const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
                return (
                  <div key={`ol-${lIdx}`} className="flex gap-2 pl-1">
                    <span className="font-mono text-xs text-slate-500 pt-0.5 tabular-nums shrink-0">{match?.[1]}</span>
                    <span>{renderInline(match?.[2] || trimmed, `${bIdx}-${lIdx}`)}</span>
                  </div>
                );
              }
              return <p key={`p-${lIdx}`}>{renderInline(line, `${bIdx}-${lIdx}`)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}
