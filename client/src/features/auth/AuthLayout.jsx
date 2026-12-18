import { Languages, MessageSquare } from 'lucide-react';

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Left branding panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 p-12 border-r border-slate-800/80">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-400">
            <Languages className="h-5 w-5" />
          </div>
          <span className="text-xl font-semibold tracking-tight">Lingofy</span>
        </div>

        <div className="space-y-6 max-w-md">
          <h1 className="text-4xl font-bold tracking-tight leading-tight">
            Different Languages. <span className="text-indigo-400">One Conversation.</span>
          </h1>
          <p className="text-slate-400 text-base leading-relaxed">
            Write in the language you think in. Lingofy automatically translates your messages for
            your conversation partner while keeping original text one tap away.
          </p>

          <div className="space-y-3 rounded-2xl bg-slate-900/70 border border-slate-800 p-5">
            <div className="flex items-start gap-3">
              <MessageSquare className="h-4 w-4 text-indigo-400 mt-1 shrink-0" />
              <div className="text-sm">
                <p className="text-slate-200 font-medium">Aarav (Hindi)</p>
                <p className="text-slate-400">&ldquo;नमस्ते, क्या हम कल बात कर सकते हैं?&rdquo;</p>
              </div>
            </div>
            <div className="border-t border-slate-800 pt-3 flex items-start gap-3">
              <MessageSquare className="h-4 w-4 text-emerald-400 mt-1 shrink-0" />
              <div className="text-sm">
                <p className="text-slate-200 font-medium">Yuki sees (Japanese)</p>
                <p className="text-emerald-300">&ldquo;こんにちは、明日お話しできますか？&rdquo;</p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">Phase 1 · Secure Authentication &amp; Language Setup</p>
      </div>

      {/* Right form panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden flex items-center gap-2.5 justify-center mb-2">
            <Languages className="h-6 w-6 text-indigo-400" />
            <span className="text-xl font-semibold">Lingofy</span>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
            <p className="text-sm text-slate-400">{subtitle}</p>
          </div>

          {children}
        </div>
      </div>
    </div>
  );
}
