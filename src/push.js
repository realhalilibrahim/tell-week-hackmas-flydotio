// Web Push without a library: VAPID (RFC 8292) and message encryption (RFC 8291, aes128gcm).
// The key pair is made on the Sprite, for this Sprite only. It opens no account anywhere.
import { createCipheriv, createECDH, createHmac, createPrivateKey, randomBytes, sign } from 'node:crypto';

const b64 = (buffer) => Buffer.from(buffer).toString('base64url');
const raw = (text) => Buffer.from(text, 'base64url');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const expand = (key, info, length) => hmac(key, Buffer.concat([info, Buffer.from([1])])).subarray(0, length);

export function createKeys() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return { publicKey: b64(ecdh.getPublicKey()), privateKey: b64(ecdh.getPrivateKey()) };
}

/** Encrypts one message for one browser. `fixed` is only for the test vector. */
export function encrypt(text, { p256dh, auth }, fixed = {}) {
  const ecdh = createECDH('prime256v1');
  if (fixed.privateKey) ecdh.setPrivateKey(raw(fixed.privateKey)); else ecdh.generateKeys();
  const salt = fixed.salt ? raw(fixed.salt) : randomBytes(16);
  const mine = ecdh.getPublicKey();
  const theirs = raw(p256dh);
  const secret = expand(hmac(raw(auth), ecdh.computeSecret(theirs)),
    Buffer.concat([Buffer.from('WebPush: info\0'), theirs, mine]), 32);
  const prk = hmac(salt, secret);
  const key = expand(prk, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = expand(prk, Buffer.from('Content-Encoding: nonce\0'), 12);
  const cipher = createCipheriv('aes-128-gcm', key, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([mine.length]), mine, body]);
}

export function vapidHeader(endpoint, { publicKey, privateKey }, subject, now = Date.now()) {
  const pub = raw(publicKey);
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: privateKey,
    x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33, 65)) } });
  const head = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const claims = b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject }));
  const signature = sign('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${claims}.${b64(signature)}, k=${publicKey}`;
}

// Only the push services of real browsers. Without this, a made-up address could make the Sprite call anything.
const SERVICES = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
export const isSubscription = (s) => typeof s?.endpoint === 'string' && s.endpoint.length < 1000 && SERVICES.test(s.endpoint)
  && raw(String(s.keys?.p256dh ?? '')).length === 65 && raw(String(s.keys?.auth ?? '')).length === 16;

/** Returns 'sent', 'gone' (the browser cancelled it) or throws. */
export async function send(subscription, message, keys, subject, fetcher = fetch) {
  const res = await fetcher(subscription.endpoint, { method: 'POST', signal: AbortSignal.timeout(20_000), body: encrypt(JSON.stringify(message), subscription.keys),
    headers: { authorization: vapidHeader(subscription.endpoint, keys, subject), 'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream', ttl: '86400', urgency: 'normal' } });
  if (res.status === 404 || res.status === 410) return 'gone';
  if (!res.ok) throw new Error(`push: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return 'sent';
}
