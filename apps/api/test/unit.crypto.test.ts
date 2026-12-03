import { createHmac } from 'node:crypto';
import { decrypt, encrypt, pkceChallenge, signJwt, verifyJwt } from '../src/platform/crypto';
import { loadConfig } from '../src/platform/config';

const SECRET = 'unit-test-secret-unit-test-secret-123';

describe('JWT', () => {
  it('round-trips claims', () => {
    const t = signJwt({ sub: 'u1', role: 'USER', did: 'd1' }, SECRET, 60);
    expect(verifyJwt(t, SECRET)).toMatchObject({ sub: 'u1', role: 'USER', did: 'd1' });
  });
  it('rejects a wrong secret, tampering and expiry', () => {
    const t = signJwt({ sub: 'u1', role: 'USER' }, SECRET, 60);
    expect(verifyJwt(t, SECRET + 'x')).toBeNull();
    const [h, , s] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ sub: 'admin', role: 'ADMIN', iat: 0, exp: 9e9 })).toString('base64url');
    expect(verifyJwt(`${h}.${forged}.${s}`, SECRET)).toBeNull();
    expect(verifyJwt(signJwt({ sub: 'u1', role: 'USER' }, SECRET, 60, Date.now() - 120_000), SECRET)).toBeNull();
  });
  it('rejects "alg: none" and other algorithms', () => {
    const payload = Buffer.from(JSON.stringify({ sub: 'u1', role: 'ADMIN', iat: 0, exp: 9e9 })).toString('base64url');
    const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    expect(verifyJwt(`${none}.${payload}.`, SECRET)).toBeNull();
    const hs512 = Buffer.from(JSON.stringify({ alg: 'HS512', typ: 'JWT' })).toString('base64url');
    const sig = createHmac('sha256', SECRET).update(`${hs512}.${payload}`).digest('base64url');
    expect(verifyJwt(`${hs512}.${payload}.${sig}`, SECRET)).toBeNull();
  });
});

describe('field encryption', () => {
  const key = Buffer.alloc(32, 3);
  it('round-trips and uses a fresh IV', () => {
    const a = encrypt('my custom instructions', key), b = encrypt('my custom instructions', key);
    expect(decrypt(a, key)).toBe('my custom instructions');
    expect(a.equals(b)).toBe(false);
    expect(a.includes(Buffer.from('custom'))).toBe(false);
  });
  it('detects tampering and wrong keys', () => {
    const a = encrypt('secret', key);
    const t = Buffer.from(a); t[t.length - 1] ^= 1;
    expect(() => decrypt(t, key)).toThrow();
    expect(() => decrypt(a, Buffer.alloc(32, 4))).toThrow();
  });
});

describe('PKCE', () => {
  it('matches the RFC 7636 appendix B example', () => {
    expect(pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
});

describe('config', () => {
  it('refuses weak or missing secrets', () => {
    expect(() => loadConfig({ DATABASE_URL: 'postgresql://x@y/z', JWT_SECRET: 'short', DATA_KEY: Buffer.alloc(32).toString('base64') })).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ DATABASE_URL: 'postgresql://x@y/z', JWT_SECRET: SECRET, DATA_KEY: 'abc' })).toThrow(/DATA_KEY/);
  });
});
