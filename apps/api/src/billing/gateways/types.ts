// Payment gateways behind one interface (decision record 10: hosted checkout only, Safepay first).

export type GatewayEventType = 'payment.succeeded' | 'payment.failed' | 'refund.succeeded' | 'subscription.canceled' | 'dispute.created';

/** A provider webhook translated into our terms. */
export interface GatewayEvent {
  id: string;
  type: GatewayEventType;
  providerPaymentId: string;
  providerSubscriptionId?: string;
  /** Our payment id, passed to the provider as metadata at checkout. Absent on automatic renewals. */
  ourRef?: string;
  amountMinor: number;
  currency: string;
  occurredAt: string;
  /** The final failed retry: the provider has given up on this renewal. */
  final?: boolean;
}

export interface CheckoutRequest {
  ourRef: string;
  userId: string;
  email: string;
  amountMinor: number;
  currency: string;
  description: string;
  recurring: boolean;
  interval?: 'MONTH' | 'YEAR';
  successUrl: string;
  cancelUrl: string;
}

export interface PaymentGateway {
  /** Stored in payments.provider. */
  readonly provider: 'SAFEPAY' | 'XPAY' | 'MANUAL';
  createCheckout(r: CheckoutRequest): Promise<{ checkoutUrl: string; providerRef: string }>;
  /** Checks the signature and freshness of a webhook and parses it; null when it is not genuine. */
  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>, now: Date): GatewayEvent | null;
  /** Server-side confirmation of a payment's state, never trusting the webhook body alone. */
  fetchPayment(providerPaymentId: string): Promise<{ status: 'SUCCEEDED' | 'FAILED' | 'PENDING' | 'REFUNDED'; amountMinor: number; currency: string } | null>;
  refund(providerPaymentId: string, amountMinor: number): Promise<{ refundId: string }>;
  cancelSubscription(providerSubscriptionId: string): Promise<void>;
}
