import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { ADMIN_EMAIL_SET, env } from '../config/env';
import { AuditLog, User, IUser } from '../models';
import { sha256 } from '../utils/crypto';
import { AppError } from '../utils/errors';

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

function issueTokens(user: IUser): TokenPair {
  const payload = {
    sub: String(user._id),
    role: user.role,
    email: user.email,
  };

  const accessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });

  const refreshToken = jwt.sign(
    { sub: String(user._id), type: 'refresh' },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );

  return { accessToken, refreshToken };
}

function sanitizeUser(user: IUser) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email ?? null,
    phone: user.phone ?? null,
    role: user.role,
    language: user.language,
  };
}

/**
 * O(1)-indexed Admin login via unique email index + ADMIN_EMAIL_SET check.
 * Farmers do not have accounts and browse prices directly.
 */
export async function login(params: { identifier: string; password: string }) {
  const email = params.identifier.trim().toLowerCase();
  const user = await User.findOne({ email });

  if (!user || !user.isActive || user.role !== 'admin') {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const validPassword = await bcrypt.compare(params.password, user.passwordHash);
  if (!validPassword) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (user.email && !ADMIN_EMAIL_SET.has(user.email) && user.role !== 'admin') {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const tokens = issueTokens(user);
  user.refreshTokenHash = sha256(tokens.refreshToken);
  await user.save();

  return {
    user: sanitizeUser(user),
    ...tokens,
  };
}

export async function refreshSession(refreshToken: string) {
  let decoded: { sub?: string; type?: string };
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as { sub?: string; type?: string };
  } catch {
    throw new AppError(401, 'Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }

  if (!decoded.sub || decoded.type !== 'refresh') {
    throw new AppError(401, 'Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  }

  const user = await User.findById(decoded.sub);
  if (
    !user ||
    !user.isActive ||
    user.role !== 'admin' ||
    user.refreshTokenHash !== sha256(refreshToken)
  ) {
    throw new AppError(401, 'Session revoked or expired', 'SESSION_REVOKED');
  }

  const tokens = issueTokens(user);
  user.refreshTokenHash = sha256(tokens.refreshToken);
  await user.save();

  return {
    user: sanitizeUser(user),
    ...tokens,
  };
}

export async function logout(userId: string): Promise<void> {
  await User.findByIdAndUpdate(userId, { $set: { refreshTokenHash: null } });
}

export async function changePassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}) {
  const user = await User.findById(params.userId);
  if (!user || !user.isActive || user.role !== 'admin') {
    throw new AppError(404, 'Admin account not found', 'USER_NOT_FOUND');
  }

  const validCurrent = await bcrypt.compare(params.currentPassword, user.passwordHash);
  if (!validCurrent) {
    throw new AppError(400, 'Current password is incorrect', 'INVALID_CURRENT_PASSWORD');
  }

  if (params.newPassword === params.currentPassword) {
    throw new AppError(
      400,
      'New password must be different from current password',
      'PASSWORD_UNCHANGED'
    );
  }

  user.passwordHash = await bcrypt.hash(params.newPassword, 12);
  const tokens = issueTokens(user);
  user.refreshTokenHash = sha256(tokens.refreshToken);
  await user.save();

  await AuditLog.create({
    adminId: new Types.ObjectId(String(user._id)),
    entityType: 'auth',
    entityId: String(user._id),
    action: 'CHANGE_PASSWORD',
    summary: `Admin password changed for ${user.email || user.name}`,
  });

  return {
    user: sanitizeUser(user),
    ...tokens,
  };
}
