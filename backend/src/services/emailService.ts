import { Resend } from 'resend';
import { env } from '../config/env';

export interface EmailSendResult {
  sent: boolean;
  id?: string;
  skippedReason?: string;
}

function getResendClient(): Resend | null {
  if (!env.RESEND_API_KEY || env.RESEND_API_KEY.startsWith('re_your_')) {
    return null;
  }
  return new Resend(env.RESEND_API_KEY);
}

async function dispatchEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<EmailSendResult> {
  const client = getResendClient();
  if (!client) {
    if (env.NODE_ENV !== 'test') {
      // eslint-disable-next-line no-console
      console.warn(`[Resend] Skipped email to ${params.to} (RESEND_API_KEY not configured)`);
    }
    return { sent: false, skippedReason: 'RESEND_API_KEY_NOT_CONFIGURED' };
  }

  const { data, error } = await client.emails.send({
    from: env.RESEND_FROM_EMAIL,
    to: [params.to],
    subject: params.subject,
    html: params.html,
    text: params.text,
  });

  if (error) {
    throw new Error(`Resend API error: ${error.message}`);
  }

  return { sent: true, id: data?.id };
}

export async function sendPasswordResetEmail(params: {
  to: string;
  name: string;
  otp: string;
}): Promise<EmailSendResult> {
  const safeName = params.name || 'User';
  return dispatchEmail({
    to: params.to,
    subject: 'AquaPrice — Password Reset Code',
    text: `Hello ${safeName},\n\nYour password reset code is: ${params.otp}\nThis code expires in 15 minutes.\n\nIf you did not request a password reset, please ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #0f766e; margin-top: 0;">AquaPrice Password Reset</h2>
        <p>Hello ${safeName},</p>
        <p>Use the verification code below to reset your password. It expires in <strong>15 minutes</strong>.</p>
        <div style="background: #f0fdfa; border: 1px solid #99f6e4; border-radius: 8px; padding: 16px; text-align: center; margin: 20px 0;">
          <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0f766e;">${params.otp}</span>
        </div>
        <p style="color: #64748b; font-size: 13px;">If you did not request this, you can safely ignore this email.</p>
      </div>
    `,
  });
}

export async function sendAccountDeletedEmail(params: {
  to: string;
  name: string;
}): Promise<EmailSendResult> {
  const safeName = params.name || 'User';
  return dispatchEmail({
    to: params.to,
    subject: 'AquaPrice — Successfully Deleted Your Account',
    text: `Hello ${safeName},\n\nYou have successfully deleted your AquaPrice account. Your personal profile data and active sessions have been removed.\n\nThank you for using AquaPrice.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="color: #0f766e; margin-top: 0;">Account Successfully Deleted</h2>
        <p>Hello ${safeName},</p>
        <p>This email confirms that you have <strong>successfully deleted your account</strong> on AquaPrice.</p>
        <p style="color: #475569;">All active login sessions and personal account credentials associated with this email have been removed.</p>
        <p style="color: #64748b; font-size: 13px; margin-top: 24px;">If you ever need live shrimp & fish prices again, you are welcome back anytime.</p>
      </div>
    `,
  });
}
