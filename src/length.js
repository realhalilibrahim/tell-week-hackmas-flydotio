// How long a recording is, read from the file itself before anyone is paid to hear it.
// Returns seconds, or null if the file does not say. A file can lie, so the real length is counted afterwards too.
const last = (values) => (values.length ? values.reduce((a, b) => Math.max(a, b), 0) : null);

function* find(file, mark) {
  const bytes = Buffer.from(mark, 'latin1');
  for (let at = file.indexOf(bytes); at >= 0; at = file.indexOf(bytes, at + bytes.length)) yield at + bytes.length;
}

/** WebM: every cluster says when it starts. None is longer than about 33 seconds. */
function webm(file) {
  const number = (at) => { // an element's size byte, then its value
    const size = file[at] & 0x7f;
    return size >= 1 && size <= 6 && at + 1 + size <= file.length ? file.readUIntBE(at + 1, size) : null;
  };
  const scaleAt = find(file, '\x2a\xd7\xb1').next().value;
  const scale = (scaleAt === undefined ? null : number(scaleAt)) ?? 1_000_000;
  const starts = [];
  for (const at of find(file, '\x1f\x43\xb6\x75')) {
    if (!file[at]) continue;
    const time = at + Math.clz32(file[at]) - 23; // the cluster's own size takes 1 to 8 bytes
    const value = file[time] === 0xe7 ? number(time + 1) : null;
    if (value !== null) starts.push((value * scale) / 1e9);
  }
  return last(starts);
}

/** Ogg Opus: every page says how many samples have been played by its end, at 48,000 a second. */
function ogg(file) {
  const ends = [];
  for (const at of find(file, 'OggS')) {
    if (at + 10 > file.length) continue;
    const samples = file.readBigInt64LE(at + 2);
    if (samples >= 0n) ends.push(Number(samples) / 48_000);
  }
  return last(ends);
}

/** MP4: the length is in the header, or, when it was written piece by piece, in the start time of each piece. */
function mp4(file) {
  const header = (name) => {
    const at = find(file, name).next().value;
    if (at === undefined || at + 32 > file.length) return null;
    const long = file[at] === 1;
    const units = file.readUInt32BE(at + (long ? 20 : 12));
    const length = long ? Number(file.readBigUInt64BE(at + 24)) : file.readUInt32BE(at + 16);
    return units ? { units, seconds: length === (long ? 2 ** 64 : 0xffffffff) ? 0 : length / units } : null;
  };
  const known = [header('mvhd')?.seconds, header('mdhd')?.seconds].filter(Boolean);
  const units = header('mdhd')?.units;
  if (units) for (const at of find(file, 'tfdt')) {
    if (at + 12 > file.length) continue;
    known.push((file[at] === 1 ? Number(file.readBigUInt64BE(at + 4)) : file.readUInt32BE(at + 4)) / units);
  }
  return last(known);
}

export function secondsIn(file, type) {
  return { 'audio/webm': webm, 'audio/ogg': ogg, 'audio/mp4': mp4 }[type]?.(file) ?? null;
}
