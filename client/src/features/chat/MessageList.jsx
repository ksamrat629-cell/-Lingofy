import { useEffect, useRef } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore.js';
import { useChatStore } from '../../store/useChatStore.js';
import { useSocket } from '../../context/SocketContext.jsx';
import { MessageBubble } from './MessageBubble.jsx';

const EMPTY_MESSAGES = [];
const EMPTY_OBJECT = {};

function formatDayLabel(isoDate) {
  const date = new Date(isoDate);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (sameDay(date, today)) return 'Today';
  if (sameDay(date, yesterday)) return 'Yesterday';
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function MessageList({ conversationId, partner }) {
  const user = useAuthStore((s) => s.user);
  const messages = useChatStore((s) => s.messagesByConv[conversationId]) ?? EMPTY_MESSAGES;
  const pagination = useChatStore((s) => s.paginationByConv[conversationId]) ?? EMPTY_OBJECT;
  const typingMap = useChatStore((s) => s.typingByConv[conversationId]) ?? EMPTY_OBJECT;
  const loadMessages = useChatStore((s) => s.loadMessages);
  const loadOlderMessages = useChatStore((s) => s.loadOlderMessages);
  const { emitMarkRead } = useSocket();

  const bottomRef = useRef(null);
  const prevLastMsgIdRef = useRef(null);
  const isPartnerTyping = partner ? Boolean(typingMap[partner.id]) : false;

  useEffect(() => {
    if (!conversationId) return;
    prevLastMsgIdRef.current = null;
    loadMessages(conversationId);
  }, [conversationId, loadMessages]);

  // Mark unread partner messages as read when opening or when messages finish loading
  useEffect(() => {
    if (!conversationId || !user || messages.length === 0) return;

    const lastMessage = messages[messages.length - 1];
    const hasUnreadFromPartner = messages.some(
      (m) => m.senderId !== user.id && m.messageStatus !== 'read'
    );

    if (hasUnreadFromPartner && document.visibilityState === 'visible') {
      emitMarkRead(conversationId, lastMessage.id);
    }
  }, [conversationId, messages, user, emitMarkRead]);

  // Auto-scroll to bottom when opening chat, receiving/sending a new bottom message, or typing starts
  useEffect(() => {
    const lastId = messages.length > 0 ? messages[messages.length - 1].id : null;
    const lastChanged = lastId !== prevLastMsgIdRef.current;

    if (lastChanged || isPartnerTyping) {
      bottomRef.current?.scrollIntoView({
        behavior: prevLastMsgIdRef.current ? 'smooth' : 'auto',
      });
    }
    prevLastMsgIdRef.current = lastId;
  }, [messages, isPartnerTyping]);

  if (pagination.isLoading && messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
          Loading conversation...
        </div>
      </div>
    );
  }

  if (pagination.error && messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-center space-y-3">
          <p className="text-sm text-rose-300">{pagination.error}</p>
          <button
            type="button"
            onClick={() => loadMessages(conversationId)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  let lastDayKey = '';

  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3">
      {pagination.hasMore && (
        <div className="flex justify-center pb-2">
          <button
            type="button"
            disabled={pagination.isLoadingOlder}
            onClick={() => loadOlderMessages(conversationId)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-3.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {pagination.isLoadingOlder && <Loader2 className="h-3 w-3 animate-spin" />}
            {pagination.isLoadingOlder ? 'Loading...' : 'Load older messages'}
          </button>
        </div>
      )}

      {messages.length === 0 ? (
        <div className="h-full flex items-center justify-center text-center py-12">
          <div className="max-w-xs space-y-1.5">
            <p className="text-sm font-medium text-slate-300">
              Say hello to {partner?.displayName || 'your contact'}
            </p>
            <p className="text-xs text-slate-500">
              Messages are saved in real time with delivery and read receipts.
            </p>
          </div>
        </div>
      ) : (
        messages.map((msg) => {
          const dayKey = new Date(msg.createdAt).toDateString();
          const showDayDivider = dayKey !== lastDayKey;
          lastDayKey = dayKey;

          return (
            <div key={msg.id} className="space-y-3">
              {showDayDivider && (
                <div className="flex justify-center">
                  <span className="rounded-full bg-slate-900 border border-slate-800 px-3 py-0.5 text-[11px] font-medium text-slate-400">
                    {formatDayLabel(msg.createdAt)}
                  </span>
                </div>
              )}
              <MessageBubble message={msg} isOwn={msg.senderId === user?.id} />
            </div>
          );
        })
      )}

      {isPartnerTyping && (
        <div className="flex justify-start">
          <div className="rounded-2xl rounded-bl-sm border border-slate-700/70 bg-slate-800/80 px-4 py-2 text-xs text-slate-300 flex items-center gap-2">
            <span className="inline-flex gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.3s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:-0.15s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-bounce" />
            </span>
            <span>{partner?.displayName} is typing...</span>
          </div>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
