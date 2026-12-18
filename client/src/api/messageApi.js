import { http } from './http.js';

export async function fetchMessages(conversationId, { cursor = null, limit = 30 } = {}) {
  const params = { limit };
  if (cursor) params.cursor = cursor;

  const { data } = await http.get(`/conversations/${conversationId}/messages`, { params });
  return {
    messages: data.data.messages,
    hasMore: Boolean(data.meta?.hasMore),
    nextCursor: data.meta?.nextCursor || null,
  };
}

export async function sendMessageFallback(conversationId, payload) {
  const { data } = await http.post(`/conversations/${conversationId}/messages`, payload);
  return data.data.message;
}

export async function markConversationRead(conversationId, lastReadMessageId) {
  const { data } = await http.post(`/conversations/${conversationId}/read`, {
    lastReadMessageId,
  });
  return data.data;
}

export async function retryMessageTranslation(messageId, targetLanguage) {
  const body = targetLanguage ? { targetLanguage } : {};
  const { data } = await http.post(`/messages/${messageId}/retry-translation`, body);
  return data.data.message;
}
