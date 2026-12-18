import crypto from 'node:crypto';
import { ApiError } from '../../utils/ApiError.js';
import { User } from '../users/user.model.js';
import { Conversation } from '../conversations/conversation.model.js';
import { ConversationParticipant } from '../conversations/conversationParticipant.model.js';
import { Message } from './message.model.js';
import * as translationService from '../translation/translation.service.js';

export function serializeMessage(doc, viewerLanguage = 'en') {
  const msg = doc.toObject ? doc.toObject() : doc;
  const translationsObj =
    msg.translations instanceof Map
      ? Object.fromEntries(msg.translations.entries())
      : msg.translations || {};

  const translatedEntry = viewerLanguage ? translationsObj[viewerLanguage] : null;

  return {
    id: msg._id.toString(),
    conversationId: msg.conversationId.toString(),
    senderId: msg.senderId.toString(),
    clientMessageId: msg.clientMessageId,
    messageType: msg.messageType,
    originalText: msg.originalText,
    originalLanguage: msg.originalLanguage,
    languageSource: msg.languageSource,
    detectionConfidence: msg.detectionConfidence ?? null,
    translatedText: translatedEntry?.text || null,
    targetLanguage: translatedEntry ? viewerLanguage : null,
    translationProvider: translatedEntry?.provider || null,
    translationStatus: msg.translationStatus,
    messageStatus: msg.messageStatus,
    deliveredAt: msg.deliveredAt || null,
    readAt: msg.readAt || null,
    createdAt: msg.createdAt,
  };
}

export async function assertConversationMember(conversationId, userId) {
  const conversation = await Conversation.findById(conversationId)
    .select('participantIds')
    .lean();
  if (!conversation) {
    throw new ApiError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  }

  const isMember = conversation.participantIds.some(
    (id) => id.toString() === userId.toString()
  );

  if (!isMember) {
    throw new ApiError(403, 'FORBIDDEN', 'You are not a participant in this conversation');
  }

  return conversation;
}

export async function sendMessage({
  senderId,
  conversationId,
  text,
  clientMessageId,
  inputLanguage = 'auto',
}) {
  const conversation = await assertConversationMember(conversationId, senderId);
  const effectiveClientMsgId = clientMessageId || crypto.randomUUID();

  // Idempotency check to avoid duplicate persistence on client retries
  const existing = await Message.findOne({
    conversationId,
    senderId,
    clientMessageId: effectiveClientMsgId,
  });

  const sender = await User.findById(senderId).select('preferredLanguage').lean();
  if (!sender) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'Sender not found');
  }

  const recipientId = conversation.participantIds
    .find((id) => id.toString() !== senderId.toString())
    ?.toString();

  const recipient = recipientId
    ? await User.findById(recipientId).select('preferredLanguage').lean()
    : null;

  if (existing) {
    return {
      duplicate: true,
      messageDoc: existing,
      conversation,
      senderLanguage: sender.preferredLanguage,
      recipientId: recipientId || null,
      recipientLanguage: recipient?.preferredLanguage || 'en',
    };
  }

  const recipientLanguage = recipient?.preferredLanguage || sender.preferredLanguage;

  const langResolution = await translationService.resolveSourceLanguage({
    text,
    inputLanguage,
    senderPreferredLanguage: sender.preferredLanguage,
  });

  const translationsMap = new Map();
  const snapshotTranslations = new Map();
  let translationStatus = 'not_needed';

  if (recipientId) {
    const translationResult = await translationService.translateForTarget({
      text,
      sourceLang: langResolution.originalLanguage,
      targetLang: recipientLanguage,
    });

    translationStatus = translationResult.translationStatus;

    if (
      translationResult.translationStatus === 'completed' &&
      translationResult.translatedText
    ) {
      translationsMap.set(recipientLanguage, {
        text: translationResult.translatedText,
        provider: translationResult.provider,
        translatedAt: new Date(),
      });
      snapshotTranslations.set(recipientLanguage, translationResult.translatedText);
    }
  }

  const messageDoc = await Message.create({
    conversationId,
    senderId,
    clientMessageId: effectiveClientMsgId,
    messageType: 'text',
    originalText: text,
    originalLanguage: langResolution.originalLanguage,
    languageSource: langResolution.languageSource,
    detectionConfidence: langResolution.detectionConfidence,
    translations: translationsMap,
    translationStatus,
    messageStatus: 'sent',
  });

  await Promise.all([
    Conversation.updateOne(
      { _id: conversationId },
      {
        $set: {
          lastMessage: {
            messageId: messageDoc._id,
            senderId: messageDoc.senderId,
            originalText: messageDoc.originalText,
            originalLanguage: messageDoc.originalLanguage,
            translations: snapshotTranslations,
            messageType: 'text',
            createdAt: messageDoc.createdAt,
          },
          lastMessageAt: messageDoc.createdAt,
        },
      }
    ),
    recipientId
      ? ConversationParticipant.updateOne(
          { conversationId, userId: recipientId },
          { $inc: { unreadCount: 1 } }
        )
      : Promise.resolve(),
  ]);

  return {
    duplicate: false,
    messageDoc,
    conversation,
    senderLanguage: sender.preferredLanguage,
    recipientId: recipientId || null,
    recipientLanguage,
  };
}

export async function retryMessageTranslation({ userId, messageId, targetLanguage }) {
  const message = await Message.findById(messageId);
  if (!message) {
    throw new ApiError(404, 'MESSAGE_NOT_FOUND', 'Message not found');
  }

  await assertConversationMember(message.conversationId, userId);

  const user = await User.findById(userId).select('preferredLanguage').lean();
  if (!user) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const resolvedTargetLang = targetLanguage || user.preferredLanguage;

  if (message.originalLanguage === resolvedTargetLang) {
    if (message.translationStatus !== 'not_needed') {
      message.translationStatus = 'not_needed';
      await message.save();
    }
    return {
      message: serializeMessage(message, resolvedTargetLang),
      targetLanguage: resolvedTargetLang,
    };
  }

  const existingEntry = message.translations.get(resolvedTargetLang);
  if (existingEntry?.text) {
    return {
      message: serializeMessage(message, resolvedTargetLang),
      targetLanguage: resolvedTargetLang,
    };
  }

  const result = await translationService.translateForTarget({
    text: message.originalText,
    sourceLang: message.originalLanguage,
    targetLang: resolvedTargetLang,
  });

  if (result.translationStatus !== 'completed' || !result.translatedText) {
    message.translationStatus = 'failed';
    await message.save();
    throw new ApiError(
      502,
      'TRANSLATION_UNAVAILABLE',
      'Translation service is temporarily unavailable. Original message is preserved.'
    );
  }

  message.translations.set(resolvedTargetLang, {
    text: result.translatedText,
    provider: result.provider,
    translatedAt: new Date(),
  });
  message.translationStatus = 'completed';
  await message.save();

  // Keep conversation sidebar snapshot in sync if this is the latest message
  await Conversation.updateOne(
    { _id: message.conversationId, 'lastMessage.messageId': message._id },
    { $set: { [`lastMessage.translations.${resolvedTargetLang}`]: result.translatedText } }
  );

  return {
    message: serializeMessage(message, resolvedTargetLang),
    targetLanguage: resolvedTargetLang,
  };
}

export async function listConversationMessages({
  userId,
  conversationId,
  cursor,
  limit = 30,
}) {
  await assertConversationMember(conversationId, userId);

  const user = await User.findById(userId).select('preferredLanguage').lean();
  const viewerLanguage = user?.preferredLanguage || 'en';

  const query = { conversationId };
  if (cursor) {
    query._id = { $lt: cursor };
  }

  const rows = await Message.find(query)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean();

  const hasMore = rows.length > limit;
  const sliced = hasMore ? rows.slice(0, limit) : rows;
  const ordered = sliced.reverse();
  const nextCursor = hasMore && ordered.length > 0 ? ordered[0]._id.toString() : null;

  return {
    messages: ordered.map((doc) => serializeMessage(doc, viewerLanguage)),
    hasMore,
    nextCursor,
  };
}

export async function markMessageDelivered({ userId, conversationId, messageId }) {
  await assertConversationMember(conversationId, userId);

  const now = new Date();
  const updated = await Message.findOneAndUpdate(
    {
      _id: messageId,
      conversationId,
      senderId: { $ne: userId },
      messageStatus: 'sent',
    },
    {
      $set: { messageStatus: 'delivered', deliveredAt: now },
      $push: { deliveredTo: { userId, at: now } },
    },
    { new: true }
  );

  return updated;
}

export async function markPendingMessagesDeliveredForUser(userId) {
  const conversations = await Conversation.find({ participantIds: userId })
    .select('_id')
    .lean();

  if (conversations.length === 0) return [];

  const convIds = conversations.map((c) => c._id);
  const pending = await Message.find({
    conversationId: { $in: convIds },
    senderId: { $ne: userId },
    messageStatus: 'sent',
  })
    .select('_id conversationId senderId')
    .lean();

  if (pending.length === 0) return [];

  const now = new Date();
  const ids = pending.map((m) => m._id);

  await Message.updateMany(
    { _id: { $in: ids }, messageStatus: 'sent' },
    {
      $set: { messageStatus: 'delivered', deliveredAt: now },
      $push: { deliveredTo: { userId, at: now } },
    }
  );

  // Group receipts by senderId + conversationId so senders receive batched status updates
  const grouped = new Map();
  for (const item of pending) {
    const key = `${item.senderId.toString()}:${item.conversationId.toString()}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        senderId: item.senderId.toString(),
        conversationId: item.conversationId.toString(),
        messageIds: [],
        timestamp: now,
      });
    }
    grouped.get(key).messageIds.push(item._id.toString());
  }

  return Array.from(grouped.values());
}

export async function markConversationRead({ userId, conversationId, lastReadMessageId }) {
  await assertConversationMember(conversationId, userId);

  const filter = {
    conversationId,
    senderId: { $ne: userId },
    messageStatus: { $in: ['sent', 'delivered'] },
  };
  if (lastReadMessageId) {
    filter._id = { $lte: lastReadMessageId };
  }

  const unreadMessages = await Message.find(filter)
    .select('_id senderId deliveredAt')
    .lean();

  const now = new Date();
  const messageIds = unreadMessages.map((m) => m._id.toString());
  const senderIds = [...new Set(unreadMessages.map((m) => m.senderId.toString()))];

  if (unreadMessages.length > 0) {
    await Message.updateMany(
      { _id: { $in: unreadMessages.map((m) => m._id) } },
      {
        $set: { messageStatus: 'read', readAt: now },
        $push: { readBy: { userId, at: now } },
      }
    );

    // Ensure deliveredAt is populated if message jumped straight from sent -> read
    await Message.updateMany(
      { _id: { $in: unreadMessages.map((m) => m._id) }, deliveredAt: null },
      { $set: { deliveredAt: now } }
    );
  }

  const participantUpdate = {
    unreadCount: 0,
    lastReadAt: now,
  };
  if (lastReadMessageId) {
    participantUpdate.lastReadMessageId = lastReadMessageId;
  }

  await ConversationParticipant.updateOne(
    { conversationId, userId },
    { $set: participantUpdate }
  );

  return {
    messageIds,
    senderIds,
    readAt: now,
  };
}
