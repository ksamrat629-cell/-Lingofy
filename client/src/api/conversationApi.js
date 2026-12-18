import { http } from './http.js';

export async function fetchConversations(limit = 30) {
  const { data } = await http.get('/conversations', { params: { limit } });
  return data.data.conversations;
}

export async function startDirectConversation(recipientId) {
  const { data } = await http.post('/conversations/direct', { recipientId });
  return data.data.conversation;
}

export async function fetchConversationById(conversationId) {
  const { data } = await http.get(`/conversations/${conversationId}`);
  return data.data.conversation;
}
