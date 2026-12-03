// Test configuration. Uses a separate database so tests never touch development data.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://interviewly:interviewly@127.0.0.1:5432/interviewly_test';
process.env.JWT_SECRET = 'test-only-secret-that-is-long-enough-1234567890';
process.env.DATA_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.WEB_URL = 'http://localhost:3001';
process.env.DEVICE_LIMIT = '2';
process.env.SPEECH_PROVIDERS = 'fake';
