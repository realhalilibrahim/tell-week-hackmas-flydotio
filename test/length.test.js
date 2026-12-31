import test from 'node:test';
import assert from 'node:assert/strict';
import { secondsIn } from '../src/length.js';

const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const webm = (seconds) => Buffer.concat([Buffer.from([0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40]), // times are in milliseconds
  ...[0, seconds * 1000].map((ms) => Buffer.concat([Buffer.from([0x1f, 0x43, 0xb6, 0x75, 0x01, 255, 255, 255, 255, 255, 255, 255, 0xe7, 0x84]), u32(ms), Buffer.alloc(2000)]))]);
const box = (name, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(name), body]); };
const header = (name, units, length) => box(name, u32(0), u32(0), u32(0), u32(units), u32(length), Buffer.alloc(80));

test('the length is read from each kind of file a browser records', () => {
  assert.equal(secondsIn(webm(59), 'audio/webm'), 59);
  const page = Buffer.alloc(14 + 20);
  page.write('OggS');
  page.writeBigInt64LE(61n * 48_000n, 6);
  assert.equal(secondsIn(page, 'audio/ogg'), 61);
  assert.equal(secondsIn(header('mvhd', 1000, 45_000), 'audio/mp4'), 45);
  assert.equal(secondsIn(Buffer.concat([header('mvhd', 1000, 0), header('mdhd', 48_000, 0), box('tfdt', u32(0), u32(48_000 * 58), u32(0))]), 'audio/mp4'), 58);
});
test('a file that does not say gives null, and a cut one does not break it', () => {
  for (const type of ['audio/webm', 'audio/ogg', 'audio/mp4']) {
    assert.equal(secondsIn(Buffer.alloc(3000), type), null);
    for (const mark of ['\x1f\x43\xb6\x75', '\x2a\xd7\xb1', 'OggS', 'mvhd', 'tfdt']) secondsIn(Buffer.concat([Buffer.alloc(9), Buffer.from(mark, 'latin1')]), type);
  }
});
