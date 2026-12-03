'use server';
// One server action for every admin form. Each operation maps to an admin API call; the API checks the
// role and two-factor sign-in, requires the reason and writes the audit log.
import { revalidatePath } from 'next/cache';
import { api, ApiError } from '@/lib/api';
import type { FormState } from '@/app/actions';

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const num = (f: FormData, k: string) => Number(str(f, k));
const optNum = (f: FormData, k: string) => (str(f, k) === '' ? undefined : num(f, k));

type Op = (f: FormData, reason: string) => Promise<{ path: string; message: string; data?: unknown }>;

const OPS: Record<string, Op> = {
  credit: async (f, reason) => {
    const minutes = num(f, 'minutes');
    await api(`/v1/admin/users/${str(f, 'userId')}/credits`, { body: { seconds: Math.round(minutes * 60), reason } });
    return { path: `/admin/users/${str(f, 'userId')}`, message: `${minutes > 0 ? 'Added' : 'Removed'} ${Math.abs(minutes)} minutes.` };
  },
  email: async (f, reason) => {
    await api(`/v1/admin/users/${str(f, 'userId')}/email`, { body: { kind: str(f, 'kind'), reason } });
    return { path: `/admin/users/${str(f, 'userId')}`, message: str(f, 'kind') === 'verify' ? 'Confirmation email sent.' : 'Password reset email sent.' };
  },
  suspend: async (f, reason) => { await api(`/v1/admin/users/${str(f, 'userId')}/suspend`, { body: { reason } }); return { path: `/admin/users/${str(f, 'userId')}`, message: 'Account suspended and signed out everywhere.' }; },
  unsuspend: async (f, reason) => { await api(`/v1/admin/users/${str(f, 'userId')}/unsuspend`, { body: { reason } }); return { path: `/admin/users/${str(f, 'userId')}`, message: 'Suspension lifted.' }; },
  revokeDevice: async (f, reason) => { await api(`/v1/admin/users/${str(f, 'userId')}/devices/${str(f, 'deviceId')}/revoke`, { body: { reason } }); return { path: `/admin/users/${str(f, 'userId')}`, message: 'Device signed out.' }; },
  cancelSubscription: async (f, reason) => { await api(`/v1/admin/users/${str(f, 'userId')}/cancel-subscription`, { body: { reason } }); return { path: `/admin/users/${str(f, 'userId')}`, message: 'Plan will end at the end of the period.' }; },
  transcript: async (f, reason) => ({ path: '', message: 'Opened. This view is in the audit log.', data: await api(`/v1/admin/sessions/${str(f, 'sessionId')}/transcript`, { body: { reason } }) }),
  deleteUser: async (f, reason) => { await api(`/v1/admin/users/${str(f, 'userId')}/delete`, { body: { reason } }); return { path: `/admin/users/${str(f, 'userId')}`, message: 'Account deleted.' }; },
  refund: async (f, reason) => { await api(`/v1/admin/payments/${str(f, 'paymentId')}/refund`, { body: { reason } }); return { path: '/admin/payments', message: 'Refund requested from the payment provider.' }; },
  replay: async (f, reason) => { await api(`/v1/admin/webhooks/${str(f, 'webhookId')}/replay`, { body: { reason } }); return { path: '/admin/payments', message: 'Webhook applied.' }; },
  createCoupon: async (f, reason) => {
    await api('/v1/admin/coupons', { body: { code: str(f, 'code'), type: str(f, 'type'), value: num(f, 'value'), maxRedemptions: optNum(f, 'maxRedemptions'), planCodes: str(f, 'planCodes') ? str(f, 'planCodes').split(',').map((x) => x.trim()) : undefined, validUntil: str(f, 'validUntil') ? new Date(str(f, 'validUntil')).toISOString() : undefined, reason } });
    return { path: '/admin/coupons', message: 'Coupon created.' };
  },
  couponState: async (f, reason) => { await api(`/v1/admin/coupons/${str(f, 'couponId')}/${str(f, 'state')}`, { body: { reason } }); return { path: '/admin/coupons', message: 'Saved.' }; },
  route: async (f, reason) => {
    await api(`/v1/admin/ai-routes/${str(f, 'routeId')}`, { method: 'PATCH', body: { enabled: f.get('enabled') === 'on', priority: num(f, 'priority'), reason } });
    return { path: '/admin/routing', message: 'Route saved. The router uses it within seconds.' };
  },
  flag: async (f, reason) => {
    const raw = str(f, 'value'), kind = str(f, 'kind');
    const value = kind === 'boolean' ? raw === 'true' : kind === 'number' ? Number(raw) : raw;
    await api(`/v1/admin/flags/${encodeURIComponent(str(f, 'key'))}`, { method: 'PUT', body: { value, reason } });
    return { path: '/admin/flags', message: 'Flag saved.' };
  },
  createRelease: async (f, reason) => {
    await api('/v1/admin/releases', { body: { platform: str(f, 'platform'), arch: str(f, 'arch'), version: str(f, 'version'), channel: str(f, 'channel'), minSupported: str(f, 'minSupported'), url: str(f, 'url'), sha256: str(f, 'sha256'), rolloutPercent: num(f, 'rolloutPercent'), notes: str(f, 'notes') || undefined, reason } });
    return { path: '/admin/releases', message: 'Release added.' };
  },
  rollout: async (f, reason) => { await api(`/v1/admin/releases/${str(f, 'releaseId')}`, { method: 'PATCH', body: { rolloutPercent: num(f, 'rolloutPercent'), reason } }); return { path: '/admin/releases', message: 'Rollout updated.' }; },
};

export async function adminDo(_: FormState, f: FormData): Promise<FormState> {
  const op = OPS[str(f, 'op')];
  if (!op) return { error: 'Unknown action.' };
  const reason = str(f, 'reason');
  if (reason.length < 5) return { error: 'Write the reason (ticket number or a short note). It goes in the audit log.', fields: { reason: 'Required' } };
  try {
    const r = await op(f, reason);
    if (r.path) revalidatePath(r.path);
    return { ok: true, message: r.message, data: r.data };
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message, code: e.code, fields: Object.fromEntries(e.fields.map((x) => [x.path, x.message])) };
    return { error: 'The action failed. Try again.' };
  }
}
