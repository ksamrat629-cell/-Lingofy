import { ApiError } from '../../utils/ApiError.js';
import { User } from './user.model.js';
import { toPublicUser, toSelfUser } from './user.serializer.js';

function escapeRegex(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function searchUsers({ currentUserId, q, limit }) {
  const normalized = q.trim();
  const safePattern = new RegExp(escapeRegex(normalized), 'i');

  const orFilters = [{ displayName: safePattern }, { username: safePattern }];

  // Match email only when input looks like an email query so broad text searches
  // don't match email domain names (e.g. "gmail") and leak discovery via email.
  if (normalized.includes('@')) {
    orFilters.push({ email: normalized.toLowerCase() });
  }

  const users = await User.find({
    _id: { $ne: currentUserId },
    $or: orFilters,
  })
    .select('username displayName avatarUrl bio preferredLanguage isOnline lastSeenAt')
    .sort({ isOnline: -1, displayName: 1 })
    .limit(limit)
    .lean();

  return users.map(toPublicUser);
}

export async function getPublicUserById(userId) {
  const user = await User.findById(userId)
    .select('username displayName avatarUrl bio preferredLanguage isOnline lastSeenAt')
    .lean();

  if (!user) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  }

  return toPublicUser(user);
}

export async function updateMyProfile(userId, updates) {
  const allowedFields = {};
  if (updates.displayName !== undefined) allowedFields.displayName = updates.displayName;
  if (updates.bio !== undefined) allowedFields.bio = updates.bio;
  if (updates.avatarUrl !== undefined) allowedFields.avatarUrl = updates.avatarUrl;
  if (updates.preferredLanguage !== undefined) {
    allowedFields.preferredLanguage = updates.preferredLanguage;
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: allowedFields },
    { new: true, runValidators: true }
  );

  if (!updated) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  }

  return toSelfUser(updated);
}
