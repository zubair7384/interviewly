// Safepay adapter: placeholder until the merchant account is approved and sandbox keys are issued
// (milestone 1 application; plan section 9). It is deliberately not written from guesses about the API.
//
// To implement with the sandbox documentation:
// - createCheckout: create a payment session (and a plan/subscription for recurring), pass `ourRef` as
//   metadata, return the hosted checkout URL.
// - verifyWebhook: check Safepay's webhook signature over the raw body and the timestamp; map event types
//   to GatewayEventType; keep the provider's event id for idempotency.
// - fetchPayment: look the payment up by its tracker/token to confirm state server-side.
// - refund and cancelSubscription: the corresponding API calls.
// The contract tests in test/unit.billing-gateway.test.ts describe the behaviour every gateway must have.
import type { PaymentGateway } from './types';

export class SafepayGateway implements PaymentGateway {
  readonly provider = 'SAFEPAY' as const;
  private fail(): never { throw new Error('Safepay is not configured yet: waiting for merchant approval and sandbox keys.'); }
  async createCheckout(): Promise<never> { this.fail(); }
  verifyWebhook(): null { return null; }
  async fetchPayment(): Promise<never> { this.fail(); }
  async refund(): Promise<never> { this.fail(); }
  async cancelSubscription(): Promise<never> { this.fail(); }
}
