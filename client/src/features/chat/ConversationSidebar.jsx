import { Link } from 'react-router-dom';
import { Languages, LogOut, MessageSquarePlus, RefreshCw, Settings } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore.js';
import { useChatStore } from '../../store/useChatStore.js';
import { Avatar } from '../../components/Avatar.jsx';
import { formatLanguageName, formatRelativeTime } from '../../utils/languageUtils.js';

export function ConversationSidebar({ onOpenSearch }) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const conversations = useChatStore((s) => s.conversations);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const isLoading = useChatStore((s) => s.isLoadingConversations);
  const error = useChatStore((s) => s.conversationsError);
  const loadConversations = useChatStore((s) => s.loadConversations);
  const selectConversation = useChatStore((s) => s.selectConversation);

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-800 bg-slate-900/70">
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-indigo-400">
            <Languages className="h-4 w-4" />
          </div>
          <span className="text-base font-semibold tracking-tight text-white">Lingofy</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenSearch}
            title="New conversation"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 transition cursor-pointer"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            New Chat
          </button>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Current User Mini Profile Card */}
      <Link
        to="/profile"
        className="flex items-center justify-between gap-3 border-b border-slate-800/80 px-4 py-3 hover:bg-slate-800/40 transition"
      >
        <div className="flex items-center gap-3 min-w-0">
          <Avatar src={user?.avatarUrl} name={user?.displayName} size="md" showStatus isOnline />
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-100 truncate">{user?.displayName}</p>
            <p className="text-xs text-indigo-300 truncate">
              {formatLanguageName(user?.preferredLanguage)}
            </p>
          </div>
        </div>
        <Settings className="h-4 w-4 text-slate-400 shrink-0" />
      </Link>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <div className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Recent Conversations
        </div>

        {isLoading ? (
          <div className="space-y-2 px-2 py-1">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 rounded-xl p-2.5 bg-slate-800/40 animate-pulse"
              >
                <div className="h-10 w-10 rounded-full bg-slate-700/70 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-2/3 rounded bg-slate-700/70" />
                  <div className="h-3 w-1/2 rounded bg-slate-800" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="m-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-center space-y-2">
            <p className="text-xs text-rose-300">{error}</p>
            <button
              type="button"
              onClick={loadConversations}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="m-2 rounded-xl border border-dashed border-slate-800 p-6 text-center space-y-3">
            <p className="text-sm font-medium text-slate-300">No conversations yet</p>
            <p className="text-xs text-slate-500">
              Search for friends or colleagues by name or email to start a multilingual chat.
            </p>
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600/20 border border-indigo-500/30 px-3 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-600/30 transition cursor-pointer"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Find People
            </button>
          </div>
        ) : (
          conversations.map((conv) => {
            const partner = conv.partner;
            const isActive = conv.id === activeConversationId;
            const preview = conv.lastMessage?.previewText || 'No messages yet';
            const timestamp = formatRelativeTime(conv.lastMessageAt);

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => selectConversation(conv.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition cursor-pointer ${
                  isActive
                    ? 'bg-indigo-600/20 border border-indigo-500/40'
                    : 'border border-transparent hover:bg-slate-800/60'
                }`}
              >
                <Avatar
                  src={partner?.avatarUrl}
                  name={partner?.displayName}
                  size="md"
                  showStatus
                  isOnline={partner?.isOnline}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-100 truncate">
                      {partner?.displayName || 'Unknown User'}
                    </p>
                    <span className="text-[11px] text-slate-500 shrink-0">{timestamp}</span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs text-slate-400 truncate">{preview}</p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-300">
                        {partner?.preferredLanguage || 'en'}
                      </span>
                      {conv.unreadCount > 0 && (
                        <span className="rounded-full bg-indigo-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
