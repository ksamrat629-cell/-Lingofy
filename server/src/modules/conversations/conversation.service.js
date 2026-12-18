import { ApiError } from '../../utils/ApiError.js';
import { User } from '../users/user.model.js';
import { toPublicUser } from '../users/user.serializer.js';
import { Conversation } from './conversation.model.js';
import { ConversationParticipant } from './conversationParticipant.model.js';

function buildDirectPairKey(userAId, userBId) {
  return [userAId.toString(), userBId.toString()].sort().join('_');
}

function formatConversation(conversation, currentUserId, participantMeta, viewerLanguage) {
  const currentIdStr = currentUserId.toString();
  const participants = (conversation.participantIds || []).map((p) => toPublicUser(p));
  const partner = participants.find((p) => p.id !== currentIdStr) || participants[0] || null;

  let formattedLastMessage = null;
  if (conversation.lastMessage && conversation.lastMessage.messageId) {
    const rawTranslations = conversation.lastMessage.translations;
    const translatedPreview =
      rawTranslations instanceof Map
        ? rawTranslations.get(viewerLanguage)
        : rawTranslations?.[viewerLanguage];

    formattedLastMessage = {
      messageId: conversation.lastMessage.messageId.toString(),
      senderId: conversation.lastMessage.senderId?.toString() || null,
      originalText: conversation.lastMessage.originalText,
      originalLanguage: conversation.lastMessage.originalLanguage,
      previewText: translatedPreview || conversation.lastMessage.originalText,
      messageType: conversation.lastMessage.messageType,
      createdAt: conversation.lastMessage.createdAt,
    };
  }

  return {
    id: conversation._id.toString(),
    type: conversation.type,
    partner,
    participants,
    unreadCount: participantMeta?.unreadCount ?? 0,
    lastReadAt: participantMeta?.lastReadAt ?? null,
    lastMessage: formattedLastMessage,
    lastMessageAt: conversation.lastMessageAt,
    createdAt: conversation.createdAt,
  };
}

export async function findOrCreateDirectConversation(currentUserId, recipientId) {
  if (currentUserId.toString() === recipientId.toString()) {
    throw new ApiError(400, 'CANNOT_CHAT_WITH_SELF', 'You cannot start a conversation with yourself');
  }

  const [currentUser, recipient] = await Promise.all([
    User.findById(currentUserId).select('preferredLanguage').lean(),
    User.findById(recipientId)
      .select('username displayName avatarUrl bio preferredLanguage isOnline lastSeenAt')
      .lean(),
  ]);

  if (!currentUser) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'Current user not found');
  }
  if (!recipient) {
    throw new ApiError(404, 'RECIPIENT_NOT_FOUND', 'Target user does not exist');
  }

  const directPairKey = buildDirectPairKey(currentUserId, recipientId);
  let conversation = await Conversation.findOne({ directPairKey }).populate(
    'participantIds',
    'username displayName avatarUrl bio preferredLanguage isOnline lastSeenAt'
  );
  let created = false;

  if (!conversation) {
    try {
      const createdDoc = await Conversation.create({
        type: 'direct',
        directPairKey,
        participantIds: [currentUserId, recipientId],
        lastMessageAt: new Date(),
      });
      created = true;

      await ConversationParticipant.bulkWrite([
        {
          updateOne: {
            filter: { conversationId: createdDoc._id, userId: currentUserId },
            update: { $setOnInsert: { conversationId: createdDoc._id, userId: currentUserId, role: 'member' } },
            upsert: true,
          },
        },
        {
          updateOne: {
            filter: { conversationId: createdDoc._id, userId: recipientId },
            update: { $setOnInsert: { conversationId: createdDoc._id, userId: recipientId, role: 'member' } },
            upsert: true,
          },
        },
      ]);

      conversation = await Conversation.findById(createdDoc._id).populate(
        'participantIds',
        'username displayName avatarUrl bio preferredLanguage isOnline lastSeenAt'
      );
    } catch (err) {
      // Handle race condition if both users initiated the same chat simultaneously
      if (err?.code === 11000) {
        conversation = await Conversation.findOne({ directPairKey }).populate(
          'participantIds',
          'username displayName avatarUrl bio preferredLanguage isOnline lastSeenAt'
        );
      } else {
        throw err;
      }
    }
  }

  const participantMeta = await ConversationParticipant.findOne({
    conversationId: conversation._id,
    userId: currentUserId,
  }).lean();

  return {
    created,
    conversation: formatConversation(
      conversation,
      currentUserId,
      participantMeta,
      currentUser.preferredLanguage
    ),
  };
}

export async function listUserConversations(currentUserId, limit = 30) {
  const [currentUser, conversations] = await Promise.all([
    User.findById(currentUserId).select('preferredLanguage').lean(),
    Conversation.find({
      type: 'direct',
      participantIds: currentUserId,
    })
      .sort({ lastMessageAt: -1 })
      .limit(limit)
      .populate(
        'participantIds',
        'username displayName avatarUrl bio preferredLanguage isOnline lastSeenAt'
      )
      .lean(),
  ]);

  if (!currentUser) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  }

  if (conversations.length === 0) {
    return [];
  }

  const conversationIds = conversations.map((c) => c._id);
  const participantRecords = await ConversationParticipant.find({
    userId: currentUserId,
    conversationId: { $in: conversationIds },
  }).lean();

  const metaByConvId = new Map(
    participantRecords.map((rec) => [rec.conversationId.toString(), rec])
  );

  return conversations.map((conv) =>
    formatConversation(
      conv,
      currentUserId,
      metaByConvId.get(conv._id.toString()),
      currentUser.preferredLanguage
    )
  );
}

export async function getConversationForUser(currentUserId, conversationId) {
  const [currentUser, conversation] = await Promise.all([
    User.findById(currentUserId).select('preferredLanguage').lean(),
    Conversation.findById(conversationId)
      .populate(
        'participantIds',
        'username displayName avatarUrl bio preferredLanguage isOnline lastSeenAt'
      )
      .lean(),
  ]);

  if (!conversation) {
    throw new ApiError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
  }

  const isParticipant = conversation.participantIds.some(
    (p) => p._id.toString() === currentUserId.toString()
  );

  if (!isParticipant) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have access to this conversation');
  }

  const participantMeta = await ConversationParticipant.findOne({
    conversationId,
    userId: currentUserId,
  }).lean();

  return formatConversation(
    conversation,
    currentUserId,
    participantMeta,
    currentUser?.preferredLanguage || 'en'
  );
}
