import { useEffect, useState } from 'react';
import { ArrowLeft, Globe, Languages, MessageSquarePlus } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore.js';
import { useChatStore } from '../../store/useChatStore.js';
import { Avatar } from '../../components/Avatar.jsx';
import { formatLanguageName, formatRelativeTime } from '../../utils/languageUtils.js';
import { ConversationSidebar } from './ConversationSidebar.jsx';
import { UserSearchModal } from './UserSearchModal.jsx';
import { MessageList } from './MessageList.jsx';
import { MessageComposer } from './MessageComposer.jsx';

export function ChatWorkspacePage() {
  const user = useAuthStore((s) => s.user);
  const conversations = useChatStore((s) => s.conversations);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const loadConversations = useChatStore((s) => s.loadConversations);
  const selectConversation = useChatStore((s) => s.selectConversation);

  const [isSearchOpen, setIsSearchOpen] = useState(false);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null;
  const partner = activeConversation?.partner || null;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-100">
      {/* Sidebar: always visible on desktop, visible on mobile only when no chat is selected */}
      <div
        className={`${
          activeConversation ? 'hidden md:block' : 'block'
        } w-full md:w-80 lg:w-96 shrink-0 h-full`}
      >
        <ConversationSidebar onOpenSearch={() => setIsSearchOpen(true)} />
      </div>

      {/* Main Conversation Pane */}
      <main
        className={`${
          activeConversation ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col h-full min-w-0 bg-slate-950`}
      >
        {activeConversation && partner ? (
          <>
            {/* Conversation Header */}
            <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900/50 px-4 sm:px-6 py-3.5 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => selectConversation(null)}
                  className="md:hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <Avatar
                  src={partner.avatarUrl}
                  name={partner.displayName}
                  size="md"
                  showStatus
                  isOnline={partner.isOnline}
                />
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-white truncate">
                    {partner.displayName}
                  </h2>
                  <p className="text-xs text-slate-400 truncate">
                    {partner.isOnline ? (
                      <span className="text-emerald-400">Online</span>
                    ) : partner.lastSeenAt ? (
                      `Last seen ${formatRelativeTime(partner.lastSeenAt)}`
                    ) : (
                      'Offline'
                    )}
                  </p>
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs text-indigo-300">
                <Globe className="h-3.5 w-3.5" />
                <span>
                  {formatLanguageName(user?.preferredLanguage)} ↔{' '}
                  {formatLanguageName(partner.preferredLanguage)}
                </span>
              </div>
            </header>

            <MessageList conversationId={activeConversation.id} partner={partner} />
            <MessageComposer conversationId={activeConversation.id} />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-400">
                <Languages className="h-7 w-7" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-bold text-white">
                  Different Languages. One Conversation.
                </h1>
                <p className="text-sm text-slate-400">
                  Select a recent conversation from the sidebar or search for a user by name or
                  email to begin a 1-to-1 chat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSearchOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition cursor-pointer"
              >
                <MessageSquarePlus className="h-4 w-4" />
                Start New Conversation
              </button>
            </div>
          </div>
        )}
      </main>

      <UserSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </div>
  );
}
