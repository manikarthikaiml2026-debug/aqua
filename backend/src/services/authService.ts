import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ADMIN_EMAIL_SET, env } from '../config/env';
import { PasswordReset, SupportedLanguage, User, IUser } from '../models';
import { sha256 } from '../utils/crypto';
import { AppError } from '../utils/errors';
import { sendAccountDeletedEmail, sendPasswordResetEmail } from './emailService';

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
 * Unified O(1)-indexed login for both Farmers and the hidden Admin email.
 * Uses unique B-tree indexes on email/phone + O(1) ADMIN_EMAIL_SET check without scanning.
 */
export async function login(params: { identifier: string; password: string }) {
  const raw = params.identifier.trim();
  const isEmail = raw.includes('@');
  const query = isEmail ? { email: raw.toLowerCase() } : { phone: raw };

  const user = await User.findOne(query);
  if (!user || !user.isActive) {
    throw new AppError(401, 'Invalid email/phone or password', 'INVALID_CREDENTIALS');
  }

  const validPassword = await bcrypt.compare(params.password, user.passwordHash);
  if (!validPassword) {
    throw new AppError(401, 'Invalid email/phone or password', 'INVALID_CREDENTIALS');
  }

  // Ensure configured admin emails retain admin role via O(1) Set check
  if (user.email && ADMIN_EMAIL_SET.has(user.email) && user.role !== 'admin') {
    user.role = 'admin';
  }

  const tokens = issueTokens(user);
  user.refreshTokenHash = sha256(tokens.refreshToken);
  await user.save();

  return {
    user: sanitizeUser(user),
    ...tokens,
  };
}

export async function registerFarmer(params: {
  name: string;
  email?: string;
  phone?: string;
  password: string;
  language?: SupportedLanguage;
}) {
  const normalizedEmail = params.email?.trim().toLowerCase();
  const normalizedPhone = params.phone?.trim();

  if (!normalizedEmail && !normalizedPhone) {
    throw new AppError(400, 'Either email or phone number is required', 'MISSING_IDENTIFIER');
  }

  if (normalizedEmail && ADMIN_EMAIL_SET.has(normalizedEmail)) {
    throw new AppError(403, 'This email is reserved', 'RESERVED_EMAIL');
  }

  const passwordHash = await bcrypt.hash(params.password, 10);
  const user = await User.create({
    name: params.name.trim(),
    ...(normalizedEmail ? { email: normalizedEmail } : {}),
    ...(normalizedPhone ? { phone: normalizedPhone } : {}),
    passwordHash,
    role: 'farmer',
    language: params.language ?? 'en',
  });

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
  if (!user || !user.isActive || user.refreshTokenHash !== sha256(refreshToken)) {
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

export async function requestPasswordReset(email: string) {
  const normalized = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalized });

  // Return uniform success message to prevent account enumeration
  if (!user || !user.isActive) {
    return { message: 'If an account with that email exists, a reset code has been sent.' };
  }

  const otp = String(crypto.randomInt(100000, 1000000));
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  await PasswordReset.create({
    userId: user._id,
    email: normalized,
    otpHash: sha256(otp),
    expiresAt,
  });

  const emailResult = await sendPasswordResetEmail({
    to: normalized,
    name: user.name,
    otp,
  });

  return {
    message: 'If an account with that email exists, a reset code has been sent.',
    emailDispatched: emailResult.sent,
  };
}

export async function resetPassword(params: {
  email: string;
  otp: string;
  newPassword: string;
}) {
  const normalized = params.email.trim().toLowerCase();
  const resetDoc = await PasswordReset.findOne({
    email: normalized,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!resetDoc || resetDoc.otpHash !== sha256(params.otp.trim())) {
    throw new AppError(400, 'Invalid or expired reset code', 'INVALID_RESET_CODE');
  }

  const passwordHash = await bcrypt.hash(params.newPassword, 10);
  await Promise.all([
    User.findByIdAndUpdate(resetDoc.userId, {
      $set: { passwordHash, refreshTokenHash: null },
    }),
    PasswordReset.findByIdAndUpdate(resetDoc._id, {
      $set: { usedAt: new Date() },
    }),
  ]);

  return { message: 'Password has been reset successfully.' };
}

export async function deleteOwnAccount(userId: string) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'User account not found', 'USER_NOT_FOUND');
  }
  if (user.role === 'admin') {
    throw new AppError(400, 'Primary admin account cannot be self-deleted', 'ADMIN_DELETE_BLOCKED');
  }

  const targetEmail = user.email;
  const targetName = user.name;

  await Promise.all([
    User.deleteOne({ _id: user._id }),
    PasswordReset.deleteMany({ userId: user._id }),
  ]);

  let emailResult = { sent: false, skippedReason: 'NO_EMAIL_ON_ACCOUNT' } as {
    sent: boolean;
    skippedReason?: string;
  };
  if (targetEmail) {
    emailResult = await sendAccountDeletedEmail({
      to: targetEmail,
      name: targetName,
    });
  }

  return {
    message: 'Successfully deleted your account.',
    emailDispatched: emailResult.sent,
  };
}
