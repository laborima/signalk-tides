/**
 * Writes the invented tide tables of sample-port: node test/fixtures/make-tables.mjs
 *
 * They hold no published prediction. The tide is two cosines with round
 * amplitudes, timed to stay near the real one off La Rochelle, so the tests can
 * complete the tables with the Slackwater station there.
 */
import { writeFileSync } from 'node:fs';

const HOUR = 3600_000;
const MOON = { amplitude: 1.6, period: 12.4206 * HOUR, high: Date.parse('2026-11-09T15:10:00Z') };
const SUN = { amplitude: 0.6, period: 12 * HOUR, high: Date.parse('2026-11-09T16:30:00Z') };
const MEAN_LEVEL = 3.5;

const wave = ({ amplitude, period, high }, t) => amplitude * Math.cos((2 * Math.PI * (t - high)) / period);
const height = (t) => MEAN_LEVEL + wave(MOON, t) + wave(SUN, t);
const paris = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' });

const days = {};
const MINUTE = 60_000;
for (let t = Date.parse('2026-09-30T20:00:00Z'); t < Date.parse('2026-12-01T00:00:00Z'); t += MINUTE) {
  const [before, now, after] = [height(t - MINUTE), height(t), height(t + MINUTE)];
  const high = now >= before && now > after;
  if (!high && !(now <= before && now < after)) continue;
  const [day, time] = paris.format(t).split(' ');
  const coefficient = high ? String(Math.round((now - MEAN_LEVEL) * 45)) : '---';
  (days[day] ??= []).push([high ? 'tide.high' : 'tide.low', time, `${now.toFixed(2)}m`, coefficient]);
}

for (const month of ['10', '11']) {
  const table = Object.fromEntries(Object.entries(days).filter(([day]) => day.startsWith(`2026-${month}`)));
  const rows = Object.entries(table).map(([day, tides]) => `  "${day}": ${JSON.stringify(tides)}`);
  writeFileSync(new URL(`sample-port/${month}_2026.json`, import.meta.url), `{\n${rows.join(',\n')}\n}\n`);
}
