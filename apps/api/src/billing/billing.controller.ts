import { Body, Controller, Get, HttpCode, Inject, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../platform/config';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ErrorCode } from '@interviewly/contracts';
import { AppError, notFound, parse } from '../platform/errors';
import { AuthGuard, CurrentUser, type AuthUser } from '../auth/auth.guard';
import { BillingService, PAYMENT_GATEWAY } from './billing.service';
import type { PaymentGateway } from './gateways/types';
import { SimulatedGateway } from './gateways/simulated';

const Checkout = z.object({ planCode: z.string().min(1).max(40), couponCode: z.string().trim().max(40).optional() }).strict();
const Refund = z.object({ paymentId: z.string().uuid() }).strict();

@Controller()
export class BillingController {
  constructor(private readonly billing: BillingService, @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway, @Inject(APP_CONFIG) private readonly cfg: AppConfig) {}

  @Get('plans')
  plans() { return this.billing.plans(); }

  @Get('billing/summary') @UseGuards(AuthGuard)
  summary(@CurrentUser() u: AuthUser) { return this.billing.summary(u.id); }

  @Post('billing/checkout') @UseGuards(AuthGuard)
  checkout(@CurrentUser() u: AuthUser, @Body() body: unknown) { const d = parse(Checkout, body); return this.billing.startCheckout(u.id, d.planCode, new Date(), d.couponCode || undefined); }

  @Post('billing/cancel') @HttpCode(200) @UseGuards(AuthGuard)
  cancel(@CurrentUser() u: AuthUser) { return this.billing.cancel(u.id); }

  @Post('billing/refund') @HttpCode(202) @UseGuards(AuthGuard)
  refund(@CurrentUser() u: AuthUser, @Body() body: unknown) { return this.billing.requestRefund(u.id, parse(Refund, body).paymentId); }

  /** Provider webhooks. The signature is checked over the raw body, so this route keeps it. */
  @Post('billing/webhooks') @HttpCode(200)
  async webhook(@Req() req: FastifyRequest & { rawBody?: Buffer }) {
    if (!req.rawBody) throw new AppError(400, ErrorCode.VALIDATION, 'Missing body.');
    const ok = await this.billing.handleWebhook(req.rawBody, req.headers);
    if (!ok) throw new AppError(401, ErrorCode.UNAUTHORIZED, 'Invalid signature.');
    return { received: true };
  }

  // ------------------------------------------------------------ simulated hosted checkout (development only)
  private sim() {
    if (!(this.gateway instanceof SimulatedGateway)) throw notFound();
    return this.gateway;
  }

  @Get('billing/simulated/checkout/:ref')
  async simPage(@Param('ref') ref: string, @Res() res: FastifyReply) {
    const c = this.sim().checkout(ref);
    if (!c) throw notFound('Checkout');
    const amount = (c.req.amountMinor / 100).toLocaleString('en-PK');
    const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
    res.header('content-type', 'text/html; charset=utf-8').header('content-security-policy', `default-src 'none'; style-src 'unsafe-inline'; form-action 'self' ${new URL(this.cfg.WEB_URL).origin}`).send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test checkout</title>
<style>body{font:16px system-ui,sans-serif;background:#F5F6FA;color:#151C3F;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;border:1px solid #DCDFEA;border-radius:10px;padding:28px;width:min(420px,92vw)}h1{font-size:20px;margin:0 0 4px}p{color:#3D4466}.amt{font-size:28px;font-weight:700;margin:16px 0}.note{background:#FDF3D8;padding:10px 12px;border-radius:6px;font-size:14px}button{font:700 15px system-ui;height:44px;border-radius:6px;padding:0 16px;cursor:pointer;margin-right:8px}.pay{background:#2E3FA3;color:#fff;border:0}.fail{background:#fff;border:1px solid #80869F}</style></head>
<body><main><h1>Test payment</h1><p>${esc(c.req.description)}</p><div class="amt">${esc(c.req.currency)} ${amount}${c.req.recurring ? ` a ${c.req.interval === 'YEAR' ? 'year' : 'month'}` : ''}</div>
<p class="note">Simulated gateway for development. No money moves. Safepay replaces this page once the merchant account is approved.</p>
<form method="post" action="/v1/billing/simulated/checkout/${encodeURIComponent(ref)}"><button class="pay" name="result" value="pay">Pay</button><button class="fail" name="result" value="decline">Decline card</button></form></main></body></html>`);
  }

  @Post('billing/simulated/checkout/:ref')
  async simComplete(@Param('ref') ref: string, @Req() req: FastifyRequest, @Res() res: FastifyReply) {
    const sim = this.sim();
    const c = sim.checkout(ref);
    if (!c) throw notFound('Checkout');
    const success = String((req.body as Record<string, unknown>)?.result ?? '') === 'pay';
    const delivery = sim.complete(ref, success, new Date());
    // Deliver the signed webhook the way a provider would (asynchronously, through the public endpoint logic).
    if (delivery) setTimeout(() => void this.billing.handleWebhook(delivery.body, delivery.headers).catch(() => undefined), 50);
    res.redirect(success ? c.req.successUrl : c.req.cancelUrl, 303);
  }
}
