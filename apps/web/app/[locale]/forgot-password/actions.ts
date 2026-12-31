'use server';

import { authClient, authConfigured } from '../../../lib/auth/server';

export async function sendPasswordResetEmail(email: string, locale: string): Promise<{ ok: boolean; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (!authConfigured()) {
    return { ok: false, error: 'Authentication is not configured.' };
  }

  const siteUrl = (process.env.AUTH_SITE_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const redirectTo = `${siteUrl}/${locale}/admin-v1/login`;

  try {
    const client = await authClient();
    const { error } = await client.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
    if (error) {
      return { ok: false, error: error.message || 'Could not send reset email.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not send reset email. Please try again.' };
  }
}
