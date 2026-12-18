import { User } from '../modules/users/user.model.js';
import { Conversation } from '../modules/conversations/conversation.model.js';
import * as messageService from '../modules/messages/message.service.js';

// Multi-tab safe socket registry: userId -> Set<socketId>
const userSockets = new Map();

export function isUserOnline(userId) {
  const sockets = userSockets.get(userId.toString());
  return Boolean(sockets && sockets.size > 0);
}

export function clearPresenceRegistry() {
  userSockets.clear();
}

export async function resetAllPresenceOnBoot() {
  await User.updateMany(
    { $or: [{ isOnline: true }, { activeSocketCount: { $gt: 0 } }] },
    { $set: { isOnline: false, activeSocketCount: 0 } }
  );
}

async function getPartnerIds(userId) {
  const conversations = await Conversation.find({ participantIds: userId })
    .select('participantIds')
    .lean();

  const partnerIds = new Set();
  const userIdStr = userId.toString();

  for (const conv of conversations) {
    for (const participantId of conv.participantIds) {
      const idStr = participantId.toString();
      if (idStr !== userIdStr) {
        partnerIds.add(idStr);
      }
    }
  }

  return Array.from(partnerIds);
}

export async function handleUserConnected(io, socket) {
  const userId = socket.data.userId;
  if (!userSockets.has(userId)) {
    userSockets.set(userId, new Set());
  }

  const sockets = userSockets.get(userId);
  const wasOffline = sockets.size === 0;
  sockets.add(socket.id);

  await User.updateOne(
    { _id: userId },
    { $set: { isOnline: true, activeSocketCount: sockets.size } }
  );

  if (wasOffline) {
    const partnerIds = await getPartnerIds(userId);
    for (const partnerId of partnerIds) {
      io.to(`user:${partnerId}`).emit('presence:update', {
        userId,
        isOnline: true,
        lastSeenAt: null,
      });
    }
  }

  // Mark any pending 'sent' messages addressed to this user as 'delivered'
  const deliveryBatches = await messageService.markPendingMessagesDeliveredForUser(userId);
  for (const batch of deliveryBatches) {
    io.to(`user:${batch.senderId}`).emit('message:status', {
      conversationId: batch.conversationId,
      messageIds: batch.messageIds,
      status: 'delivered',
      timestamp: batch.timestamp,
      byUserId: userId,
    });
  }
}

export async function handleUserDisconnected(io, socket) {
  const userId = socket.data.userId;
  const sockets = userSockets.get(userId);
  if (!sockets) return;

  sockets.delete(socket.id);

  if (sockets.size === 0) {
    userSockets.delete(userId);
    const lastSeenAt = new Date();

    await User.updateOne(
      { _id: userId },
      { $set: { isOnline: false, activeSocketCount: 0, lastSeenAt } }
    );

    const partnerIds = await getPartnerIds(userId);
    for (const partnerId of partnerIds) {
      io.to(`user:${partnerId}`).emit('presence:update', {
        userId,
        isOnline: false,
        lastSeenAt,
      });
    }
  } else {
    await User.updateOne(
      { _id: userId },
      { $set: { activeSocketCount: sockets.size } }
    );
  }
}
