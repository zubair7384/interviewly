-- CreateTable
CREATE TABLE "ai_routes" (
    "id" UUID NOT NULL,
    "purpose" "AiPurpose" NOT NULL,
    "tier" "ModelTier" NOT NULL,
    "priority" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "max_tokens" INTEGER NOT NULL DEFAULT 600,
    "first_token_timeout_ms" INTEGER NOT NULL DEFAULT 3000,
    "input_usd_per_m" DECIMAL(10,4),
    "cached_usd_per_m" DECIMAL(10,4),
    "output_usd_per_m" DECIMAL(10,4),
    "params" JSONB NOT NULL DEFAULT '{}',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_routes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ai_routes_purpose_tier_priority_key" ON "ai_routes"("purpose", "tier", "priority");

-- Starting routes from docs/milestone-1/provider-shortlist.md. A route is skipped while its provider has
-- no API key. Prices: Anthropic from the published price list (Nov 2026); others stay NULL until
-- confirmed from the provider's price page, and costs are then logged as unknown rather than guessed.
INSERT INTO "ai_routes" ("id", "purpose", "tier", "priority", "provider", "model", "max_tokens", "first_token_timeout_ms", "input_usd_per_m", "cached_usd_per_m", "output_usd_per_m", "updated_at") VALUES
  (gen_random_uuid(), 'ANSWER',            'FAST',   1, 'anthropic', 'claude-haiku-5-5',       600,  3000, 0.10, NULL, 0.50, now()),
  (gen_random_uuid(), 'ANSWER',            'FAST',   2, 'gemini',    'gemini-3.5-flash-lite',  600,  3000, NULL, NULL, NULL, now()),
  (gen_random_uuid(), 'ANSWER',            'FAST',   3, 'openai',    'gpt-6-luna',             600,  3000, NULL, NULL, NULL, now()),
  (gen_random_uuid(), 'ANSWER',            'STRONG', 1, 'anthropic', 'claude-sonnet-5-5',      900,  4000, 2.00, 0.10, 10.00, now()),
  (gen_random_uuid(), 'ANSWER',            'STRONG', 2, 'openai',    'gpt-6.1-terra',          900,  4000, NULL, NULL, NULL, now()),
  (gen_random_uuid(), 'QUESTION_CLASSIFY', 'FAST',   1, 'gemini',    'gemini-3.5-flash-lite',  60,   1500, NULL, NULL, NULL, now()),
  (gen_random_uuid(), 'QUESTION_CLASSIFY', 'FAST',   2, 'anthropic', 'claude-haiku-5-5',       60,   1500, 0.10, NULL, 0.50, now()),
  (gen_random_uuid(), 'DOCUMENT_PARSE',    'FAST',   1, 'anthropic', 'claude-haiku-5-5',       1500, 15000, 0.10, NULL, 0.50, now()),
  (gen_random_uuid(), 'DOCUMENT_PARSE',    'FAST',   2, 'gemini',    'gemini-3.5-flash-lite',  1500, 15000, NULL, NULL, NULL, now()),
  (gen_random_uuid(), 'EMBEDDING',         'FAST',   1, 'openai',    'text-embedding-3-small', 0,    10000, NULL, NULL, NULL, now()),
  (gen_random_uuid(), 'EMBEDDING',         'FAST',   2, 'gemini',    'gemini-embedding-001',   0,    10000, NULL, NULL, NULL, now());
