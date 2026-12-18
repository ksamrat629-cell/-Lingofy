/**
 * Public-safe projection for other users (search results, chat partners).
 * Deliberately excludes private fields such as email and passwordHash.
 */
export function toPublicUser(user) {
  if (!user) return null;
  return {
    id: user._id.toString(),
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl || null,
    bio: user.bio || '',
    preferredLanguage: user.preferredLanguage,
    isOnline: Boolean(user.isOnline),
    lastSeenAt: user.lastSeenAt || null,
  };
}

/**
 * Self projection for the authenticated user's own profile/session.
 */
export function toSelfUser(user) {
  if (!user) return null;
  return {
    ...toPublicUser(user),
    email: user.email,
    accountType: user.accountType,
    createdAt: user.createdAt,
  };
}
