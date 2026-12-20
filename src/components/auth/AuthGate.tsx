import { Lock, ShieldCheck, Server, KeyRound, Moon, Sun } from 'lucide-react';

export function AuthGate({
  loading,
  error,
  theme,
  onToggleTheme,
  onSignIn,
}: {
  loading: boolean;
  error: string | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onSignIn: () => void;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#090C11] dark:text-slate-100">
      <header className="h-14 px-6 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-white/80 dark:bg-[#0D1117]/80 backdrop-blur">
        <div className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
          <span className="w-6 h-6 rounded bg-blue-600 text-white inline-flex items-center justify-center text-xs font-bold">
            A
          </span>
          <span>AetherOps</span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="p-2 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 border border-slate-200 dark:border-slate-800/90 rounded-xl overflow-hidden bg-white dark:bg-[#10151E] shadow-xl">
          <div className="lg:col-span-3 p-8 lg:p-10 space-y-6 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800/80">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400">
              <ShieldCheck className="w-4 h-4" />
              <span>Protected Enterprise Control Plane</span>
            </div>
            <div className="space-y-3">
              <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                Sign in to access AetherOps
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                This platform enforces verified authentication, role-based access control, and encrypted workspace storage before exposing any agents, MCP connectors, servers, or enterprise records.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1117]">
                <Lock className="w-4 h-4 text-blue-600 dark:text-blue-400 mb-2" />
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">AES-256-GCM Vault</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Encrypt sensitive agent instructions, employee notes, and enterprise payloads before storage.
                </p>
              </div>
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1117]">
                <Server className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mb-2" />
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">Multi-Server & MCP</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  Coordinate Linux/Windows workers, Streamable HTTP/SSE/Stdio MCP tools, and Power BI workflows.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 p-8 flex flex-col justify-center space-y-5 bg-slate-50/50 dark:bg-[#0D1117]/60">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Verified Authorization</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Continue with your verified Google workspace account. Backend API routes validate your cryptographic ID token on every request.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-md border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{loading ? 'Verifying session…' : 'Sign in with Google'}</span>
            </button>

            <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-1 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>• All LLM and connector keys stay strictly server-side</div>
              <div>• Six enterprise RBAC tiers enforced across API & database rules</div>
              <div>• Unauthorized requests are blocked with HTTP 401</div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
