import { Languages, LogOut, CheckCircle2, Clock } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore.js';

export function DashboardPlaceholderPage() {
  const user = useAuthStore((s) => s.user);
  const languages = useAuthStore((s) => s.languages);
  const logout = useAuthStore((s) => s.logout);

  const userLang = languages.find((l) => l.code === user?.preferredLanguage);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/60 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Languages className="h-6 w-6 text-indigo-400" />
          <span className="text-lg font-semibold tracking-tight">Lingofy</span>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-medium text-slate-200">{user?.displayName}</p>
            <p className="text-xs text-slate-400">@{user?.username}</p>
          </div>
          <button
            onClick={logout}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900/60 p-8 space-y-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-1 text-xs font-medium text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Phase 1 Authenticated Session Active
            </span>
            <h1 className="text-2xl font-bold">Welcome, {user?.displayName}</h1>
            <p className="text-sm text-slate-400">
              Your preferred incoming translation language is set to{' '}
              <span className="font-semibold text-indigo-300">
                {userLang ? `${userLang.name} (${userLang.nativeName})` : user?.preferredLanguage}
              </span>
              .
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5 text-sm">
            <p className="font-medium text-slate-200 flex items-center gap-2">
              <Clock className="h-4 w-4 text-indigo-400" />
              Upcoming Implementation Phases
            </p>
            <ul className="space-y-1.5 text-slate-400 list-disc list-inside">
              <li>Phase 2: Profile editing, preferred language switching, and user search</li>
              <li>Phase 3: Real-time 1-to-1 chat with Socket.IO, presence, and receipts</li>
              <li>Phase 4: Automatic language detection + Google Cloud Translation</li>
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
