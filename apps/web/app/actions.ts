'use server';
// Server actions: every form posts here, and these call the API from the server. Next.js checks the
// Origin header on server actions, which protects them from cross-site form posts.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { api, ApiError, clearTokens, COOKIE, saveTokens, type TokenPair } from '@/lib/api';

export type FormState = { ok?: boolean; error?: string; code?: string; fields?: Record<string, string>; message?: string; redirectTo?: string; data?: any } | null;

const POLICY_VERSION = '2026-12';
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
/** Only same-site paths are allowed as a destination after sign-in. */
const safeNext = (n: string) => (n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : '/app');

function fail(e: unknown): FormState {
  if (e instanceof ApiError) {
    const fields = Object.fromEntries(e.fields.map((x) => [x.path, x.message]));
    return { error: e.message, code: e.code, fields };
  }
  console.error(e);
  return { error: 'Interviewly is not reachable right now. Try again in a minute.' };
}

export async function signUp(_: FormState, f: FormData): Promise<FormState> {
  if (f.get('terms') !== 'on') return { error: 'Accept the terms and privacy policy to continue.', fields: { terms: 'Required' } };
  try {
    await api('/v1/auth/register', { auth: false, body: { email: str(f, 'email'), password: String(f.get('password') ?? ''), name: str(f, 'name') || undefined, acceptTermsVersion: POLICY_VERSION } });
    return { ok: true, message: str(f, 'email') };
  } catch (e) { return fail(e); }
}

export async function signIn(_: FormState, f: FormData): Promise<FormState> {
  let tokens: TokenPair;
  try {
    tokens = await api<TokenPair>('/v1/auth/login', { auth: false, body: { email: str(f, 'email'), password: String(f.get('password') ?? ''), mfaCode: str(f, 'mfaCode') || undefined } });
  } catch (e) { return fail(e); }
  await saveTokens(tokens);
  redirect(safeNext(str(f, 'next')));
}

export async function signOut() {
  const refresh = (await cookies()).get(COOKIE.refresh)?.value;
  if (refresh) await api('/v1/auth/logout', { auth: false, body: { refreshToken: refresh } }).catch(() => undefined);
  await clearTokens();
  redirect('/');
}

export async function verifyEmail(_: FormState, f: FormData): Promise<FormState> {
  try { await api('/v1/auth/verify-email', { auth: false, body: { token: str(f, 'token') } }); return { ok: true }; } catch (e) { return fail(e); }
}

export async function forgotPassword(_: FormState, f: FormData): Promise<FormState> {
  try { await api('/v1/auth/forgot-password', { auth: false, body: { email: str(f, 'email') } }); return { ok: true, message: str(f, 'email') }; } catch (e) { return fail(e); }
}

export async function resetPassword(_: FormState, f: FormData): Promise<FormState> {
  try { await api('/v1/auth/reset-password', { auth: false, body: { token: str(f, 'token'), password: String(f.get('password') ?? '') } }); return { ok: true }; } catch (e) { return fail(e); }
}

/** Approves a desktop sign-in started by the app (PKCE). Returns the interviewly:// link to open. */
export async function approveDesktop(_: FormState, f: FormData): Promise<FormState> {
  try {
    const r = await api<{ redirect: string }>('/v1/auth/desktop/authorize', { body: {
      codeChallenge: str(f, 'challenge'), codeChallengeMethod: str(f, 'method'), state: str(f, 'state'),
      device: { fingerprint: str(f, 'fingerprint'), platform: str(f, 'platform'), appVersion: str(f, 'appVersion') || undefined, label: str(f, 'label') || undefined },
    } });
    if (!r.redirect.startsWith('interviewly://')) return { error: 'Unexpected response from the server.' };
    return { ok: true, redirectTo: r.redirect };
  } catch (e) { return fail(e); }
}

export async function updateProfile(_: FormState, f: FormData): Promise<FormState> {
  try {
    await api('/v1/me', { method: 'PATCH', body: { name: str(f, 'name') || undefined } });
    await api('/v1/me/settings', { method: 'PATCH', body: { answerStyle: str(f, 'answerStyle') || undefined, customInstructions: str(f, 'customInstructions'), retentionDays: Number(str(f, 'retentionDays') || 30) } });
    revalidatePath('/app', 'layout');
    return { ok: true, message: 'Saved.' };
  } catch (e) { return fail(e); }
}

export async function revokeDevice(f: FormData) {
  await api(`/v1/me/devices/${encodeURIComponent(str(f, 'id'))}`, { method: 'DELETE' });
  revalidatePath('/app/settings');
}

export async function deleteAccount(_: FormState, f: FormData): Promise<FormState> {
  if (str(f, 'confirm') !== 'DELETE') return { error: 'Type DELETE to confirm.', fields: { confirm: 'Type DELETE' } };
  try { await api('/v1/me', { method: 'DELETE' }); } catch (e) { return fail(e); }
  await clearTokens();
  redirect('/?deleted=1');
}

export async function addDocument(_: FormState, f: FormData): Promise<FormState> {
  const kind = str(f, 'kind') === 'JOB_DESCRIPTION' ? 'JOB_DESCRIPTION' : 'RESUME';
  const file = f.get('file');
  try {
    if (file instanceof File && file.size > 0) {
      if (file.size > 5 * 1024 * 1024) return { error: 'The file is larger than 5 MB.' };
      const body = new FormData();
      body.set('file', file, file.name);
      const q = new URLSearchParams({ kind, ...(str(f, 'title') ? { title: str(f, 'title') } : {}) });
      await api(`/v1/documents/upload?${q}`, { raw: body });
    } else {
      const text = str(f, 'text');
      if (!text) return { error: 'Choose a file or paste the text.' };
      await api('/v1/documents', { body: { kind, title: str(f, 'title') || (kind === 'RESUME' ? 'My resume' : 'Job description'), text } });
    }
    revalidatePath('/app', 'layout');
    return { ok: true, message: 'Added. Reading it now; this takes a few seconds.' };
  } catch (e) { return fail(e); }
}

export async function deleteDocument(f: FormData) {
  await api(`/v1/documents/${encodeURIComponent(str(f, 'id'))}`, { method: 'DELETE' });
  revalidatePath('/app', 'layout');
}

export async function startCheckout(f: FormData) {
  const r = await api<{ checkoutUrl: string }>('/v1/billing/checkout', { body: { planCode: str(f, 'plan') } });
  // Only the configured gateway's hosted page (or the simulated one on the API) is a valid destination.
  const url = new URL(r.checkoutUrl);
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Unexpected checkout address.');
  redirect(r.checkoutUrl);
}

export async function cancelPlan(_: FormState): Promise<FormState> {
  try { await api('/v1/billing/cancel', { body: {} }); revalidatePath('/app/billing'); return { ok: true, message: 'Your plan will end at the end of this period.' }; } catch (e) { return fail(e); }
}

export async function requestRefund(_: FormState, f: FormData): Promise<FormState> {
  try { await api('/v1/billing/refund', { body: { paymentId: str(f, 'paymentId') } }); revalidatePath('/app/billing'); return { ok: true, message: 'Refund requested. It usually completes within a few minutes.' }; } catch (e) { return fail(e); }
}

export async function mfaSetup(_: FormState): Promise<FormState> {
  try { return { ok: true, data: await api<{ secret: string; otpauthUrl: string }>('/v1/me/mfa/setup', { body: {} }) }; } catch (e) { return fail(e); }
}

export async function mfaEnable(_: FormState, f: FormData): Promise<FormState> {
  try {
    await api('/v1/me/mfa/enable', { body: { secret: str(f, 'secret'), code: str(f, 'code') } });
    revalidatePath('/app/settings');
    return { ok: true, message: 'Two-factor sign-in is on. Next time you sign in, enter a code from the app.' };
  } catch (e) { return { ...fail(e), data: { secret: str(f, 'secret') } }; }
}

export async function startMock(_: FormState, f: FormData): Promise<FormState> {
  let id: string;
  try {
    const r = await api<{ session: { id: string } }>('/v1/mock-sessions', { body: {
      focus: str(f, 'focus') || 'mixed', count: Number(str(f, 'count') || 5),
      resumeId: str(f, 'resumeId') || undefined, jobId: str(f, 'jobId') || undefined, role: str(f, 'role') || undefined,
    } });
    id = r.session.id;
  } catch (e) { return fail(e); }
  redirect(`/app/mock/${id}`);
}

/** A fresh single-use ticket (60 seconds) for the browser to open the real-time socket. */
export async function mockTicket(id: string): Promise<{ url: string; ticket: string }> {
  return api(`/v1/mock-sessions/${encodeURIComponent(id)}/ticket`, { body: {} });
}

export async function finishMock(id: string) {
  await api(`/v1/mock-sessions/${encodeURIComponent(id)}/finish`, { body: {} });
  redirect(`/app/mock/${id}/report`);
}
