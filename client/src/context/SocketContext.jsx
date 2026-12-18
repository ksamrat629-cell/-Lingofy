import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuthStore } from '../store/useAuthStore.js';
import { useChatStore } from '../store/useChatStore.js';
import * as messageApi from '../api/messageApi.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const activeConversationId = useChatStore((s) => s.activeConversationId);

  const socketRef = useRef(null);
  const activeConvRef = useRef(activeConversationId);
  const previousJoinedRef = useRef(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    activeConvRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    if (!accessToken || !user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setIsConnected(false);
      previousJoinedRef.current = null;
      return undefined;
    }

    const socket = io(SOCKET_URL, {
      auth: { token: accessToken },
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      const currentConvId = activeConvRef.current;
      if (currentConvId) {
        socket.emit('conversation:join', { conversationId: currentConvId });
        previousJoinedRef.current = currentConvId;
      }
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    socket.on('message:new', ({ conversationId, message }) => {
      const store = useChatStore.getState();
      store.reconcileMessage(conversationId, message);

      const isFromPartner = message.senderId !== user.id;
      if (isFromPartner) {
        socket.emit('message:delivered', {
          conversationId,
          messageId: message.id,
        });

        if (
          activeConvRef.current === conversationId &&
          document.visibilityState === 'visible'
        ) {
          socket.emit('message:read', {
            conversationId,
            lastReadMessageId: message.id,
          });
          store.clearConversationUnread(conversationId);
        }
      }
    });

    socket.on('message:status', (payload) => {
      useChatStore.getState().updateMessageStatuses(payload);
    });

    socket.on('message:translation_updated', ({ conversationId, message }) => {
      if (conversationId && message) {
        useChatStore.getState().reconcileMessage(conversationId, message);
      }
    });

    socket.on('conversation:updated', (payload) => {
      const store = useChatStore.getState();
      const exists = store.conversations.some((c) => c.id === payload.conversationId);
      if (!exists) {
        store.loadConversations();
      } else {
        store.applyConversationUpdate(payload);
      }
    });

    socket.on('conversation:read_sync', ({ conversationId }) => {
      useChatStore.getState().clearConversationUnread(conversationId);
    });

    socket.on('presence:update', (payload) => {
      useChatStore.getState().updateUserPresence(payload);
    });

    socket.on('typing:update', (payload) => {
      if (payload.userId !== user.id) {
        useChatStore.getState().setTypingStatus(payload);
      }
    });

    return () => {
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      setIsConnected(false);
    };
  }, [accessToken, user?.id]);

  // Join/leave conversation room when activeConversationId changes
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !isConnected) return;

    const prev = previousJoinedRef.current;
    if (prev && prev !== activeConversationId) {
      socket.emit('conversation:leave', { conversationId: prev });
    }

    if (activeConversationId) {
      socket.emit('conversation:join', { conversationId: activeConversationId });
      previousJoinedRef.current = activeConversationId;
    } else {
      previousJoinedRef.current = null;
    }
  }, [activeConversationId, isConnected]);

  const deliverMessage = useCallback(
    async ({ conversationId, clientMessageId, text, inputLanguage = 'auto' }) => {
      const store = useChatStore.getState();
      const socket = socketRef.current;

      if (socket && socket.connected) {
        await new Promise((resolve) => {
          socket.emit(
            'message:send',
            {
              conversationId,
              clientMessageId,
              text,
              inputLanguage,
            },
            (ack) => {
              if (ack?.ok && ack.data?.message) {
                store.reconcileMessage(conversationId, ack.data.message);
              } else {
                store.markOptimisticFailed(
                  conversationId,
                  clientMessageId,
                  ack?.error?.message || 'Failed to send message'
                );
              }
              resolve();
            }
          );
        });
      } else {
        try {
          const saved = await messageApi.sendMessageFallback(conversationId, {
            clientMessageId,
            text,
            inputLanguage,
          });
          store.reconcileMessage(conversationId, saved);
        } catch (err) {
          store.markOptimisticFailed(
            conversationId,
            clientMessageId,
            err.response?.data?.error?.message || 'Failed to send message'
          );
        }
      }
    },
    []
  );

  const sendMessage = useCallback(
    async ({ conversationId, text, inputLanguage = 'auto' }) => {
      if (!user || !conversationId || !text.trim()) return;

      const clientMessageId = crypto.randomUUID();
      const trimmedText = text.trim();

      useChatStore.getState().addOptimisticMessage(conversationId, {
        id: `temp-${clientMessageId}`,
        conversationId,
        senderId: user.id,
        clientMessageId,
        messageType: 'text',
        originalText: trimmedText,
        originalLanguage: user.preferredLanguage,
        translatedText: null,
        messageStatus: 'sending',
        createdAt: new Date().toISOString(),
      });

      await deliverMessage({
        conversationId,
        clientMessageId,
        text: trimmedText,
        inputLanguage,
      });
    },
    [user, deliverMessage]
  );

  const retrySendMessage = useCallback(
    async (message) => {
      if (!message?.conversationId || !message?.clientMessageId) return;
      useChatStore.getState().reconcileMessage(message.conversationId, {
        ...message,
        messageStatus: 'sending',
        sendError: null,
      });
      await deliverMessage({
        conversationId: message.conversationId,
        clientMessageId: message.clientMessageId,
        text: message.originalText,
        inputLanguage: message.languageSource === 'manual' ? message.originalLanguage : 'auto',
      });
    },
    [deliverMessage]
  );

  const emitMarkRead = useCallback((conversationId, lastReadMessageId) => {
    if (!conversationId) return;
    useChatStore.getState().clearConversationUnread(conversationId);

    const socket = socketRef.current;
    if (socket && socket.connected) {
      socket.emit('message:read', { conversationId, lastReadMessageId });
    } else {
      messageApi.markConversationRead(conversationId, lastReadMessageId).catch(() => {});
    }
  }, []);

  const emitTypingStart = useCallback((conversationId) => {
    const socket = socketRef.current;
    if (socket && socket.connected && conversationId) {
      socket.emit('typing:start', { conversationId });
    }
  }, []);

  const emitTypingStop = useCallback((conversationId) => {
    const socket = socketRef.current;
    if (socket && socket.connected && conversationId) {
      socket.emit('typing:stop', { conversationId });
    }
  }, []);

  return (
    <SocketContext.Provider
      value={{
        isConnected,
        sendMessage,
        retrySendMessage,
        emitMarkRead,
        emitTypingStart,
        emitTypingStop,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return ctx;
}
