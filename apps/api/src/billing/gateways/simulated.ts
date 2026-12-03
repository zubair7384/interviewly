// A hosted-checkout gateway that runs inside the API, for development and tests while the Safepay
// merchant account and sandbox keys are pending. It behaves like a real provider where it matters:
// checkout happens on its own page, results arrive only as signed webhooks (HMAC-SHA256 over the raw
// body with a timestamp, refused after 5 minutes), payment state can be confirmed server-side, and
// subscriptions renew, fail and retry. Refused in production.
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { CheckoutRequest, GatewayEvent, GatewayEventType, PaymentGateway } from './types';

interface SimCheckout { ref: string; req: CheckoutRequest; done: boolean }
interface SimPayment { id: string; status: 'SUCCEEDED' | 'FAILED' | 'PENDING' | 'REFUNDED'; amountMinor: number; currency: string; ourRef?: string; subscriptionId?: string }
interface SimSubscription { id: string; amountMinor: number; currency: string; canceled: boolean }

export const SIM_SIGNATURE_HEADER = 'x-sim-signature';

export class SimulatedGateway implements PaymentGateway {
  readonly provider = 'MANUAL' as const;
  readonly checkouts = new Map<string, SimCheckout>();
  readonly payments = new Map<string, SimPayment>();
  readonly subscriptions = new Map<string, SimSubscription>();

  constructor(private readonly secret: string, private readonly publicApiUrl: string) {
    if (secret.length < 16) throw new Error('The simulated gateway secret must be at least 16 characters.');
  }

  async createCheckout(r: CheckoutRequest) {
    const ref = `sim_co_${randomUUID()}`;
    this.checkouts.set(ref, { ref, req: r, done: false });
    return { checkoutUrl: `${this.publicApiUrl.replace(/\/$/, '')}/v1/billing/simulated/checkout/${ref}`, providerRef: ref };
  }

  checkout(ref: string) { return this.checkouts.get(ref) ?? null; }

  /** The customer pays (or the card is declined) on the hosted page. Returns the webhook to deliver. */
  complete(ref: string, success: boolean, now: Date) {
    const c = this.checkouts.get(ref);
    if (!c || c.done) return null;
    c.done = true;
    const pay: SimPayment = { id: `sim_pay_${randomUUID()}`, status: success ? 'SUCCEEDED' : 'FAILED', amountMinor: c.req.amountMinor, currency: c.req.currency, ourRef: c.req.ourRef };
    if (success && c.req.recurring) {
      const sub: SimSubscription = { id: `sim_sub_${randomUUID()}`, amountMinor: c.req.amountMinor, currency: c.req.currency, canceled: false };
      this.subscriptions.set(sub.id, sub);
      pay.subscriptionId = sub.id;
    }
    this.payments.set(pay.id, pay);
    return this.event(success ? 'payment.succeeded' : 'payment.failed', pay, now);
  }

  /** The provider charges a subscription at the start of a new period. */
  renew(subscriptionId: string, success: boolean, now: Date, final = false) {
    const sub = this.subscriptions.get(subscriptionId);
    if (!sub || sub.canceled) return null;
    const pay: SimPayment = { id: `sim_pay_${randomUUID()}`, status: success ? 'SUCCEEDED' : 'FAILED', amountMinor: sub.amountMinor, currency: sub.currency, subscriptionId };
    this.payments.set(pay.id, pay);
    return this.event(success ? 'payment.succeeded' : 'payment.failed', pay, now, final);
  }

  /** A chargeback opened by the customer's bank. */
  dispute(providerPaymentId: string, now: Date) {
    const p = this.payments.get(providerPaymentId);
    return p ? this.event('dispute.created', p, now) : null;
  }

  private event(type: GatewayEventType, p: SimPayment, now: Date, final = false) {
    const e: GatewayEvent = { id: `sim_evt_${randomUUID()}`, type, providerPaymentId: p.id, providerSubscriptionId: p.subscriptionId, ourRef: p.ourRef, amountMinor: p.amountMinor, currency: p.currency, occurredAt: now.toISOString(), ...(final ? { final } : {}) };
    return this.sign(e, now);
  }

  /** Signed webhook body and headers, as the provider would POST them. */
  sign(e: GatewayEvent, now: Date) {
    const body = Buffer.from(JSON.stringify(e));
    const t = Math.floor(now.getTime() / 1000);
    const sig = createHmac('sha256', this.secret).update(`${t}.`).update(body).digest('hex');
    return { event: e, body, headers: { [SIM_SIGNATURE_HEADER]: `t=${t},v1=${sig}`, 'content-type': 'application/json' } };
  }

  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>, now: Date): GatewayEvent | null {
    const h = headers[SIM_SIGNATURE_HEADER];
    const m = typeof h === 'string' ? /^t=(\d+),v1=([0-9a-f]{64})$/.exec(h) : null;
    if (!m) return null;
    const t = Number(m[1]);
    if (Math.abs(now.getTime() / 1000 - t) > 300) return null; // replayed or badly delayed
    const expected = createHmac('sha256', this.secret).update(`${t}.`).update(rawBody).digest();
    const got = Buffer.from(m[2], 'hex');
    if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null;
    try { return JSON.parse(rawBody.toString('utf8')) as GatewayEvent; } catch { return null; }
  }

  async fetchPayment(id: string) {
    const p = this.payments.get(id);
    return p ? { status: p.status, amountMinor: p.amountMinor, currency: p.currency } : null;
  }

  async refund(id: string, amountMinor: number) {
    const p = this.payments.get(id);
    if (!p || p.status !== 'SUCCEEDED') throw new Error('Payment cannot be refunded.');
    if (amountMinor !== p.amountMinor) throw new Error('Only full refunds are supported.');
    p.status = 'REFUNDED';
    return { refundId: `sim_ref_${randomUUID()}` };
  }

  /** Webhook for a completed refund. */
  refundEvent(providerPaymentId: string, now: Date) {
    const p = this.payments.get(providerPaymentId);
    return p ? this.event('refund.succeeded', p, now) : null;
  }

  async cancelSubscription(id: string) {
    const s = this.subscriptions.get(id);
    if (s) s.canceled = true;
  }
}
