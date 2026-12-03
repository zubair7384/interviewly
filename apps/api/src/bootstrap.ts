import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { RequestMethod } from '@nestjs/common';
import { AppModule } from './app.module';
import { loadConfig } from './platform/config';
import multipart from '@fastify/multipart';
import { MAX_UPLOAD_BYTES } from './documents/extract';

/** Builds the configured app; shared by main.ts and the end-to-end tests. */
export async function createApp(opts: { logger?: false } = {}) {
  const cfg = loadConfig();
  if (cfg.THROTTLE_DISABLED === '1' && cfg.NODE_ENV === 'production') throw new Error('THROTTLE_DISABLED cannot be used in production.');
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ trustProxy: cfg.TRUST_PROXY.split(',').map((x) => x.trim()).filter(Boolean), bodyLimit: 1_048_576 }),
    // rawBody: webhook signatures are checked over the exact bytes received.
    { logger: opts.logger ?? ['error', 'warn', 'log'], rawBody: true },
  );
  app.setGlobalPrefix('v1', { exclude: [{ path: 'health', method: RequestMethod.GET }, { path: 'ready', method: RequestMethod.GET }] });
  app.enableCors({ origin: cfg.corsOrigins, credentials: false });
  const fastify = app.getHttpAdapter().getInstance();
  // Resume uploads: one file, 5 MB, no other fields parsed as files.
  await app.register(multipart as any, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5, parts: 6 } });
  fastify.addHook('onSend', async (_req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Cache-Control', 'no-store');
    if (cfg.NODE_ENV === 'production') reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  });
  app.enableShutdownHooks();
  return { app, cfg };
}
