import { createApp } from './bootstrap';

async function main() {
  const { app, cfg } = await createApp();
  await app.listen(cfg.PORT, cfg.HOST);
  console.log(`API listening on http://${cfg.HOST}:${cfg.PORT} (${cfg.NODE_ENV})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
