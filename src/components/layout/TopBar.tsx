import { LogIn, LogOut, Menu, Moon, OctagonX, Sun } from 'lucide-react';
import type { NavSectionId, UserRole } from '../../types/platform';
import { NAV_LABELS } from './Sidebar';

export function TopBar({
  activeSection,
  theme,
  onToggleTheme,
  onOpenMobileMenu,
  onStopAllAgents,
  userEmail,
  userDisplayName,
  userRole,
  authLoading,
  onSignIn,
  onSignOut,
  isSignedIn,
}: {
  activeSection: NavSectionId;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onStopAllAgents: () => void;
  userEmail: string;
  userDisplayName: string;
  userRole: UserRole;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  isSignedIn: boolean;
}) {
  const current = NAV_LABELS[activeSection];

  return (
    <header className="h-14 sticky top-0 z-30 bg-white/95 dark:bg-[#0D1117]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800/80 px-4 lg:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-2 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {current.group}
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
            /
          </span>
          <span className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
            {current.title}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onStopAllAgents}
          className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-md text-xs font-medium text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors whitespace-nowrap shrink-0"
          title="Emergency stop all running agent tasks and execution jobs"
          aria-label="Stop All Agents"
        >
          <OctagonX className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Stop All Agents</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="p-2 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <div className="hidden md:flex items-center gap-2.5 pl-2 border-l border-slate-200 dark:border-slate-800">
          <img
            src="/src/assets/images/avatar_platform_admin_1797778594754.jpg"
            alt={userDisplayName}
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="leading-tight">
            <div className="text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {userDisplayName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {userRole}
            </div>
          </div>
        </div>

        {isSignedIn ? (
          <button
            type="button"
            onClick={onSignOut}
            disabled={authLoading}
            aria-label={`Sign out ${userEmail}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            disabled={authLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign in</span>
          </button>
        )}
      </div>
    </header>
  );
}
