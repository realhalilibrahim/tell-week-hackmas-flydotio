// The lock on a private Tell Week Agent. A one-time link lets the owner choose a code. After that only the code opens it.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const DAY = 86_400_000;
const same = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

export function createDoor({ store, clock = Date.now }) {
  const lock = () => store.read('lock', {});
  const hash = (code, salt) => scryptSync(code, salt, 32).toString('hex');
  const stamp = (until, key) => `${until}.${createHmac('sha256', key).update(String(until)).digest('base64url')}`;
  let wrong = [];
  const issue = () => stamp(clock() + 180 * DAY, lock().key);
  return {
    claimed: () => Boolean(lock().code),
    /** Makes the one-time link's secret. Does nothing once a code exists. */
    invite() {
      if (lock().code) return null;
      const invite = lock().invite ?? randomBytes(18).toString('base64url');
      store.write('lock', { invite });
      return invite;
    },
    claim(invite, code) {
      const l = lock();
      if (l.code || !l.invite || !same(invite, l.invite)) return null;
      const salt = randomBytes(16).toString('hex');
      store.write('lock', { salt, code: hash(code, salt), key: randomBytes(32).toString('hex') });
      return issue();
    },
    /** Returns a pass, null for a wrong code, or 'wait' after ten wrong ones in an hour. */
    enter(code) {
      wrong = wrong.filter((t) => t > clock() - 3_600_000);
      if (wrong.length >= 10) return 'wait';
      const l = lock();
      if (l.code && same(hash(code, l.salt), l.code)) return issue();
      wrong.push(clock());
      return null;
    },
    knows(pass) {
      const { key } = lock();
      const until = Number(String(pass ?? '').split('.')[0]);
      return Boolean(key) && until > clock() && same(pass, stamp(until, key));
    },
  };
}
