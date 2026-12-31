// Puts Tell Week Agent on a Sprite, from your own computer. The token never goes to the Sprite.
//   SPRITES_TOKEN=... node scripts/deploy.js demo tw-agent
//   SPRITES_TOKEN=... node scripts/deploy.js home tw-home Europe/Istanbul
import { execFileSync } from 'node:child_process';

const [mode, name, timezone = 'UTC'] = process.argv.slice(2);
if (!['demo', 'home'].includes(mode) || !/^tw-[a-z0-9-]+$/.test(name ?? '')) throw new Error('use: node scripts/deploy.js demo|home tw-NAME [time zone]');
const API = 'https://api.sprites.dev/v1';
const HEADERS = { authorization: `Bearer ${process.env.SPRITES_TOKEN}`, 'sprites-api-version': '2026-12-01' };
async function api(method, path, body, raw = false) {
  const res = await fetch(API + path, { method, headers: { ...HEADERS, 'content-type': raw ? 'application/octet-stream' : 'application/json' },
    body: body === undefined ? undefined : raw ? body : JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
  const text = await res.text();
  if (!res.ok && res.status !== 404) throw new Error(`${method} ${path}: HTTP ${res.status} ${text.slice(0, 300)}`);
  if (res.status === 404) return null;
  const lines = text.trim().split('\n');
  try { return JSON.parse(lines.at(-1)); } catch { return text; }
}
const run = async (command) => {
  const out = await api('POST', `/sprites/${name}/exec`, { argv: ['/bin/bash', '-lc', command] });
  if (out?.exit_status !== 0) throw new Error(`on the Sprite: ${out?.stderr || out?.stdout || JSON.stringify(out)}`);
  return out.stdout.trim();
};

let sprite = await api('GET', `/sprites/${name}`);
if (!sprite) { await api('POST', '/sprites', { name }); console.log('made', name); }
await api('PUT', `/sprites/${name}`, { spend_limit: { amount_cents: 300 } }); // at most $3 a month for the computer

// Only what git knows about is sent: no notes, no secrets, no local data.
const files = execFileSync('git', ['ls-files', 'package.json', 'server.js', 'wake.js', 'src', 'public']).toString().trim().split('\n');
const pack = execFileSync('tar', ['czf', '-', ...files], { maxBuffer: 50_000_000 });
await api('PUT', `/sprites/${name}/fs/write?path=/home/sprite/app.tgz&mkdir=true`, pack, true);
await run('rm -rf /home/sprite/app.next && mkdir -p /home/sprite/app.next && tar xzf /home/sprite/app.tgz -C /home/sprite/app.next && rm /home/sprite/app.tgz && rm -rf /home/sprite/app.old && (mv /home/sprite/app /home/sprite/app.old 2>/dev/null || true) && mv /home/sprite/app.next /home/sprite/app');

await api('PUT', `/sprites/${name}/services/http`, { endpoint: { port: 8080, protocol: 'http' }, restart: 'always',
  process: { argv: ['/bin/bash', '-lc', `cd /home/sprite/app && exec env MODE=${mode} SPACE=${name} DATA=/home/sprite/data node server.js`] } });
await api('POST', `/sprites/${name}/services/http/restart`, {}).catch((e) => console.log(e.message));
// The app's own code lock guards "home", so its address can be opened by a phone that has no Fly.io login.
await api('PUT', `/sprites/${name}`, { url_settings: { auth: 'public' } });

if (mode === 'home') {
  await api('PUT', `/sprites/${name}/automations/sunday`, { when: { type: 'cron', expression: '0 19 * * SUN', timezone },
    action: { type: 'exec', argv: ['/bin/bash', '-lc', 'cd /home/sprite/app && DATA=/home/sprite/data node wake.js'], after: 'sleep_if_woken', timeout: 180 } });
}
// Speech, meaning and the model go through the Sprites gateway. The open internet is closed, except for the phones' push services.
await api('POST', `/sprites/${name}/policy/network`, { rules: [
  ...(mode === 'home' ? ['*.push.apple.com', 'fcm.googleapis.com', '*.push.services.mozilla.com', '*.notify.windows.com'].map((domain) => ({ domain, action: 'allow' })) : []),
  { domain: '*', action: 'deny' }] });
sprite = await api('GET', `/sprites/${name}`);
console.log(mode, sprite.url);
if (mode === 'home') { // the first visit needs a one-time link; once a code is chosen there is none
  const invite = await run(`cd /home/sprite/app && node --input-type=module -e "import { createDoor } from './src/door.js'; import { createStore } from './src/store.js'; const door = createDoor({ store: createStore('/home/sprite/data') }); if (!door.claimed()) console.log(door.invite());"`);
  if (invite) console.log(`open this once and choose your code: ${sprite.url}/#invite=${invite.split('\n').at(-1)}`);
}
