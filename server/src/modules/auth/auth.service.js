import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { User } from '../users/user.model.js';
import { toSelfUser } from '../users/user.serializer.js';
import { RefreshToken } from './refreshToken.model.js';

const BCRYPT_ROUNDS = 12;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      accountType: user.accountType,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );
}

function signRefreshToken(userId) {
  return jwt.sign(
    {
      sub: userId.toString(),
      jti: crypto.randomUUID(),
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: `${env.JWT_REFRESH_EXPIRES_DAYS}d` }
  );
}

async function issueTokenPair(user, metadata = {}) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user._id);
  const expiresAt = new Date(
    Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000
  );

  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    userAgent: metadata.userAgent || '',
    ipAddress: metadata.ipAddress || '',
    expiresAt,
  });

  return { accessToken, refreshToken };
}

export async function registerUser(input, metadata) {
  const existing = await User.findOne({
    $or: [{ email: input.email }, { username: input.username }],
  }).lean();

  if (existing) {
    const field = existing.email === input.email ? 'email' : 'username';
    throw new ApiError(409, 'USER_ALREADY_EXISTS', `That ${field} is already registered`, [
      { field, message: `That ${field} is already registered` },
    ]);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  const user = await User.create({
    username: input.username,
    email: input.email,
    passwordHash,
    displayName: input.displayName,
    preferredLanguage: input.preferredLanguage,
  });

  const tokens = await issueTokenPair(user, metadata);
  return {
    user: toSelfUser(user),
    ...tokens,
  };
}

export async function loginUser({ identifier, password }, metadata) {
  const normalized = identifier.trim().toLowerCase();
  const user = await User.findOne({
    $or: [{ email: normalized }, { username: normalized }],
  }).select('+passwordHash');

  if (!user) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid credentials');
  }

  const tokens = await issueTokenPair(user, metadata);
  return {
    user: toSelfUser(user),
    ...tokens,
  };
}

export async function refreshSession(rawRefreshToken, metadata) {
  if (!rawRefreshToken) {
    throw new ApiError(401, 'MISSING_REFRESH_TOKEN', 'Refresh token is required');
  }

  let payload;
  try {
    payload = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET);
  } catch {
    throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Invalid or expired refresh token');
  }

  const tokenRecord = await RefreshToken.findOne({
    tokenHash: hashToken(rawRefreshToken),
  });

  if (!tokenRecord) {
    throw new ApiError(401, 'INVALID_REFRESH_TOKEN', 'Refresh session not found');
  }

  // Detect refresh token reuse: revoke all user sessions as a precaution
  if (tokenRecord.isRevoked) {
    await RefreshToken.updateMany(
      { userId: tokenRecord.userId, isRevoked: false },
      { $set: { isRevoked: true } }
    );
    throw new ApiError(
      401,
      'REFRESH_TOKEN_REUSED',
      'Refresh token reuse detected. Please log in again.'
    );
  }

  if (tokenRecord.expiresAt.getTime() <= Date.now()) {
    throw new ApiError(401, 'REFRESH_TOKEN_EXPIRED', 'Refresh token has expired');
  }

  const user = await User.findById(payload.sub);
  if (!user) {
    throw new ApiError(401, 'USER_NOT_FOUND', 'User associated with session no longer exists');
  }

  tokenRecord.isRevoked = true;
  await tokenRecord.save();

  const tokens = await issueTokenPair(user, metadata);
  return {
    user: toSelfUser(user),
    ...tokens,
  };
}

export async function logoutSession(rawRefreshToken) {
  if (!rawRefreshToken) {
    return;
  }

  await RefreshToken.updateOne(
    { tokenHash: hashToken(rawRefreshToken) },
    { $set: { isRevoked: true } }
  );
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return toSelfUser(user);
}
