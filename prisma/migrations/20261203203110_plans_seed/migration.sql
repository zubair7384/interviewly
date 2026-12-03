-- Plan catalogue from plan section 9 (decided 3 Dec 2026: Pakistan first, Pro PKR 6,000, caps 5/15/30 hours).
-- Prices in minor units (paisa). live_seconds is the allowance per month (packs: total). Annual plans
-- cost 10 times the monthly price and grant the monthly allowance each month.
INSERT INTO "plans" ("id", "code", "name", "currency", "price_minor", "interval", "live_seconds", "mock_limit", "model_tier", "rollover_months", "validity_days", "active") VALUES
  (gen_random_uuid(), 'trial',          'Free trial',      'PKR', 0,        'ONE_TIME', 1200,   1,   'FAST',   0, 30,  true),
  (gen_random_uuid(), 'pack_3h',        'Hour pack, 3 h',  'PKR', 200000,   'ONE_TIME', 10800,  6,   'ROUTED', 0, 365, true),
  (gen_random_uuid(), 'pack_10h',       'Hour pack, 10 h', 'PKR', 550000,   'ONE_TIME', 36000,  20,  'ROUTED', 0, 365, true),
  (gen_random_uuid(), 'extra_1h',       'Extra hour',      'PKR', 50000,    'ONE_TIME', 3600,   0,   'ROUTED', 0, 365, true),
  (gen_random_uuid(), 'basic_monthly',  'Basic',           'PKR', 250000,   'MONTH',    18000,  10,  'FAST',   1, NULL, true),
  (gen_random_uuid(), 'pro_monthly',    'Pro',             'PKR', 600000,   'MONTH',    54000,  40,  'ROUTED', 1, NULL, true),
  (gen_random_uuid(), 'premium_monthly','Premium',         'PKR', 2000000,  'MONTH',    108000, 100, 'STRONG', 1, NULL, true),
  (gen_random_uuid(), 'basic_annual',   'Basic, yearly',   'PKR', 2500000,  'YEAR',     18000,  10,  'FAST',   1, NULL, true),
  (gen_random_uuid(), 'pro_annual',     'Pro, yearly',     'PKR', 6000000,  'YEAR',     54000,  40,  'ROUTED', 1, NULL, true),
  (gen_random_uuid(), 'premium_annual', 'Premium, yearly', 'PKR', 20000000, 'YEAR',     108000, 100, 'STRONG', 1, NULL, true);
