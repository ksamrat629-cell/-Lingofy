import { create } from 'zustand';
import * as conversationApi from '../api/conversationApi.js';
import * as messageApi from '../api/messageApi.js';

const STATUS_RANK = {
  failed: 0,
  sending: 1,
  sent: 2,
  delivered: 3,
  read: 4,
};

function canAdvanceStatus(currentStatus, nextStatus) {
  return (STATUS_RANK[nextStatus] ?? 0) >= (STATUS_RANK[currentStatus] ?? 0);
}

export const useChatStore = create((set, get) => ({
  conversations: [],
  activeConversationId: null,
  isLoadingConversations: false,
  conversationsError: '',

  messagesByConv: {},
  paginationByConv: {},
  typingByConv: {},

  loadConversations: async () => {
    set({ isLoadingConversations: true, conversationsError: '' });
    try {
      const conversations = await conversationApi.fetchConversations();
      set({ conversations, isLoadingConversations: false });
    } catch (err) {
      set({
        isLoadingConversations: false,
        conversationsError:
          err.response?.data?.error?.message || 'Could not load conversations',
      });
    }
  },

  selectConversation: (conversationId) => set({ activeConversationId: conversationId }),

  startDirectChat: async (recipientId) => {
    const conversation = await conversationApi.startDirectConversation(recipientId);
    set((state) => {
      const others = state.conversations.filter((c) => c.id !== conversation.id);
      return {
        conversations: [conversation, ...others],
        activeConversationId: conversation.id,
      };
    });
    return conversation;
  },

  loadMessages: async (conversationId) => {
    if (!conversationId) return;

    set((state) => ({
      paginationByConv: {
        ...state.paginationByConv,
        [conversationId]: {
          ...(state.paginationByConv[conversationId] || {}),
          isLoading: true,
          error: '',
        },
      },
    }));

    try {
      const { messages, hasMore, nextCursor } = await messageApi.fetchMessages(conversationId);
      set((state) => ({
        messagesByConv: {
          ...state.messagesByConv,
          [conversationId]: messages,
        },
        paginationByConv: {
          ...state.paginationByConv,
          [conversationId]: {
            hasMore,
            nextCursor,
            isLoading: false,
            isLoadingOlder: false,
            error: '',
          },
        },
      }));
    } catch (err) {
      set((state) => ({
        paginationByConv: {
          ...state.paginationByConv,
          [conversationId]: {
            ...(state.paginationByConv[conversationId] || {}),
            isLoading: false,
            error: err.response?.data?.error?.message || 'Failed to load messages',
          },
        },
      }));
    }
  },

  loadOlderMessages: async (conversationId) => {
    const page = get().paginationByConv[conversationId];
    if (!page || !page.hasMore || !page.nextCursor || page.isLoadingOlder) return;

    set((state) => ({
      paginationByConv: {
        ...state.paginationByConv,
        [conversationId]: { ...page, isLoadingOlder: true, error: '' },
      },
    }));

    try {
      const { messages, hasMore, nextCursor } = await messageApi.fetchMessages(conversationId, {
        cursor: page.nextCursor,
      });

      set((state) => {
        const existing = state.messagesByConv[conversationId] || [];
        const existingIds = new Set(existing.map((m) => m.id));
        const olderUnique = messages.filter((m) => !existingIds.has(m.id));

        return {
          messagesByConv: {
            ...state.messagesByConv,
            [conversationId]: [...olderUnique, ...existing],
          },
          paginationByConv: {
            ...state.paginationByConv,
            [conversationId]: {
              hasMore,
              nextCursor,
              isLoading: false,
              isLoadingOlder: false,
              error: '',
            },
          },
        };
      });
    } catch (err) {
      set((state) => ({
        paginationByConv: {
          ...state.paginationByConv,
          [conversationId]: {
            ...state.paginationByConv[conversationId],
            isLoadingOlder: false,
            error: err.response?.data?.error?.message || 'Failed to load older messages',
          },
        },
      }));
    }
  },

  addOptimisticMessage: (conversationId, optimisticMsg) => {
    set((state) => {
      const existing = state.messagesByConv[conversationId] || [];
      return {
        messagesByConv: {
          ...state.messagesByConv,
          [conversationId]: [...existing, optimisticMsg],
        },
      };
    });
  },

  reconcileMessage: (conversationId, serverMsg) => {
    set((state) => {
      const existing = state.messagesByConv[conversationId] || [];
      const matchIndex = existing.findIndex(
        (m) =>
          (serverMsg.id && m.id === serverMsg.id) ||
          (serverMsg.clientMessageId && m.clientMessageId === serverMsg.clientMessageId)
      );

      let nextList;
      if (matchIndex >= 0) {
        const current = existing[matchIndex];
        const mergedStatus = canAdvanceStatus(current.messageStatus, serverMsg.messageStatus)
          ? serverMsg.messageStatus
          : current.messageStatus;
        nextList = [...existing];
        nextList[matchIndex] = { ...current, ...serverMsg, messageStatus: mergedStatus };
      } else {
        nextList = [...existing, serverMsg];
      }

      return {
        messagesByConv: {
          ...state.messagesByConv,
          [conversationId]: nextList,
        },
      };
    });
  },

  markOptimisticFailed: (conversationId, clientMessageId, errorMsg) => {
    set((state) => {
      const existing = state.messagesByConv[conversationId] || [];
      return {
        messagesByConv: {
          ...state.messagesByConv,
          [conversationId]: existing.map((m) =>
            m.clientMessageId === clientMessageId
              ? { ...m, messageStatus: 'failed', sendError: errorMsg }
              : m
          ),
        },
      };
    });
  },

  updateMessageStatuses: ({ conversationId, messageIds, status, timestamp }) => {
    if (!conversationId || !Array.isArray(messageIds) || messageIds.length === 0) return;
    const idSet = new Set(messageIds);

    set((state) => {
      const existing = state.messagesByConv[conversationId];
      if (!existing) return state;

      const updated = existing.map((m) => {
        if (!idSet.has(m.id)) return m;
        if (!canAdvanceStatus(m.messageStatus, status)) return m;

        return {
          ...m,
          messageStatus: status,
          deliveredAt: status === 'delivered' ? timestamp || m.deliveredAt : m.deliveredAt,
          readAt: status === 'read' ? timestamp || m.readAt : m.readAt,
        };
      });

      return {
        messagesByConv: {
          ...state.messagesByConv,
          [conversationId]: updated,
        },
      };
    });
  },

  applyConversationUpdate: ({ conversationId, lastMessage, lastMessageAt, incrementUnread }) => {
    set((state) => {
      const isCurrentlyActive = state.activeConversationId === conversationId;
      const found = state.conversations.some((c) => c.id === conversationId);

      if (!found) {
        return state;
      }

      const updated = state.conversations
        .map((c) => {
          if (c.id !== conversationId) return c;
          return {
            ...c,
            lastMessage,
            lastMessageAt,
            unreadCount:
              incrementUnread && !isCurrentlyActive ? (c.unreadCount || 0) + 1 : c.unreadCount,
          };
        })
        .sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));

      return { conversations: updated };
    });
  },

  clearConversationUnread: (conversationId) => {
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === conversationId ? { ...c, unreadCount: 0 } : c
      ),
    }));
  },

  retryTranslation: async (conversationId, messageId, targetLanguage) => {
    const updatedMessage = await messageApi.retryMessageTranslation(messageId, targetLanguage);
    get().reconcileMessage(conversationId, updatedMessage);
    return updatedMessage;
  },

  updateUserPresence: ({ userId, isOnline, lastSeenAt }) => {
    set((state) => ({
      conversations: state.conversations.map((conv) => {
        if (!conv.partner || conv.partner.id !== userId) return conv;
        return {
          ...conv,
          partner: {
            ...conv.partner,
            isOnline,
            lastSeenAt: lastSeenAt ?? conv.partner.lastSeenAt,
          },
        };
      }),
    }));
  },

  setTypingStatus: ({ conversationId, userId, isTyping }) => {
    set((state) => {
      const currentMap = state.typingByConv[conversationId] || {};
      return {
        typingByConv: {
          ...state.typingByConv,
          [conversationId]: {
            ...currentMap,
            [userId]: isTyping,
          },
        },
      };
    });
  },

  resetChatState: () =>
    set({
      conversations: [],
      activeConversationId: null,
      isLoadingConversations: false,
      conversationsError: '',
      messagesByConv: {},
      paginationByConv: {},
      typingByConv: {},
    }),
}));
