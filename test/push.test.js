import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { createKeys, encrypt, isSubscription, send, vapidHeader } from '../src/push.js';

// The worked example in RFC 8291, section 5.
const p256dh = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const auth = 'BTBZMqHH6r4Tts7J_aSIgg';

test('encrypts exactly like the example in RFC 8291', () => {
  const out = encrypt('When I grow up, I want to be a watermelon', { p256dh, auth },
    { privateKey: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', salt: 'DGv6ra1nlYgDCS1FRnbzlw' });
  assert.equal(out.toString('base64url'), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('the signature can be checked with the public key', () => {
  const keys = createKeys();
  const [, token] = vapidHeader('https://web.push.apple.com/abc', keys, 'https://example.com').match(/t=([^,]+), k=/);
  const [head, claims, signature] = token.split('.');
  const pub = Buffer.from(keys.publicKey, 'base64url');
  const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, 'https://web.push.apple.com');
});
test('only real push services are accepted', () => {
  const ok = (endpoint) => isSubscription({ endpoint, keys: { p256dh, auth } });
  for (const url of ['https://web.push.apple.com/x', 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x']) assert.ok(ok(url), url);
  for (const url of ['http://web.push.apple.com/x', 'https://evil.com/push.apple.com/', 'https://sprite.internal/', 'https://push.apple.com.evil.com/']) assert.ok(!ok(url), url);
  assert.ok(!isSubscription({ endpoint: 'https://web.push.apple.com/x', keys: {} }));
});
test('a cancelled subscription is reported, other errors are thrown', async () => {
  const sub = { endpoint: 'https://web.push.apple.com/x', keys: { p256dh, auth } };
  const go = (status) => send(sub, { a: 1 }, createKeys(), 'https://example.com', async () => new Response('', { status }));
  assert.equal(await go(410), 'gone');
  assert.equal(await go(201), 'sent');
  await assert.rejects(go(403), /403/);
});
