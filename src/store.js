// Everything the agent knows is in one folder on the Sprite's own disk.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function createStore(dir) {
  mkdirSync(join(dir, 'audio'), { recursive: true, mode: 0o700 });
  const file = (name) => join(dir, `${name}.json`);
  const read = (name, empty) => (existsSync(file(name)) ? JSON.parse(readFileSync(file(name), 'utf8')) : empty);
  const write = (name, value) => { // a crash in the middle must not leave half a file
    writeFileSync(`${file(name)}.new`, JSON.stringify(value), { mode: 0o600 });
    renameSync(`${file(name)}.new`, file(name));
  };
  const audio = (week) => join(dir, 'audio', `week-${Number(week)}`);
  return {
    dir, read, write,
    weeks: () => read('weeks', []),
    saveWeek(week, recording) {
      const weeks = read('weeks', []);
      if (recording) writeFileSync(audio(week.week), recording, { mode: 0o600 }); else rmSync(audio(week.week), { force: true });
      write('weeks', [...weeks.filter((w) => w.week !== week.week), week].sort((a, b) => a.week - b.week));
    },
    updateWeek(number, change) {
      const weeks = read('weeks', []);
      const week = weeks.find((w) => w.week === number);
      if (!week) return null;
      Object.assign(week, change);
      write('weeks', weeks);
      return week;
    },
    recording: (week) => (existsSync(audio(week)) ? readFileSync(audio(week)) : null),
    forgetAll() {
      rmSync(join(dir, 'audio'), { recursive: true, force: true });
      mkdirSync(join(dir, 'audio'), { recursive: true, mode: 0o700 });
      write('weeks', []);
    },
  };
}
