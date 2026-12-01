#!/usr/bin/env node
// Estimate listening time from data/play-counts/listening-history.json.
// Each play counts as --minutes (default 4). lastPlayed is only the latest
// play of a track, so the date span is not the same as total time.
//
//   pnpm stats
//   pnpm today
//   pnpm stats -- 2026-11-29
//   pnpm stats -- --minutes 3.5 --top 20

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const MINUTES_PER_YEAR = 365.25 * MINUTES_PER_DAY;
const NEPAL = 'Asia/Kathmandu';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const jsonPath = path.join(root, 'data/play-counts/listening-history.json');

function flag(name) {
  const key = `--${name}`;
  const index = process.argv.indexOf(key);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (value == null || value.startsWith('--')) {
    console.error(`Missing value for ${key}`);
    process.exit(1);
  }
  return value;
}

function positionals() {
  const values = [];
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--minutes' || arg === '--top') {
      i += 1;
      continue;
    }
    if (arg.startsWith('--')) continue;
    values.push(arg);
  }
  return values;
}

function nepalDate(ms) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: NEPAL,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

function parseDay(raw) {
  if (raw == null) return null;
  if (raw === 'today') return nepalDate(Date.now());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    console.error('Use today or a date like 2026-11-29');
    process.exit(1);
  }
  const [year, month, day] = raw.split('-').map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  const real =
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day;
  if (!real) {
    console.error(`Invalid date: ${raw}`);
    process.exit(1);
  }
  return raw;
}

const minutesEach = Number(flag('minutes') ?? 4);
const topN = Number(flag('top') ?? 10);
const days = positionals();
if (days.length > 1) {
  console.error('Pass one date. Example: pnpm stats -- 2026-11-29');
  process.exit(1);
}
const day = parseDay(days[0]);

if (!Number.isFinite(minutesEach) || minutesEach <= 0) {
  console.error('--minutes must be a number greater than 0');
  process.exit(1);
}
if (!Number.isInteger(topN) || topN < 0) {
  console.error('--top must be a whole number');
  process.exit(1);
}

let store;
try {
  store = JSON.parse(readFileSync(jsonPath, 'utf8'));
} catch (error) {
  console.error(`Could not read ${jsonPath}: ${error.message}`);
  process.exit(1);
}

const allEntries = Object.values(store?.entries ?? {}).filter((entry) => entry && typeof entry === 'object');
const entries = day
  ? allEntries.filter((entry) => {
      const at = Number(entry.lastPlayed);
      return Number.isFinite(at) && at > 0 && nepalDate(at) === day;
    })
  : allEntries;

if (day) {
  const played = entries
    .filter((entry) => Number.isFinite(Number(entry.lastPlayed)))
    .sort((a, b) => Number(a.lastPlayed) - Number(b.lastPlayed));

  if (played.length === 0) {
    console.log(`No tracks on ${day}`);
    process.exit(0);
  }

  const first = Number(played[0].lastPlayed);
  const last = Number(played[played.length - 1].lastPlayed);
  const BREAK_MS = 20 * 60 * 1000;

  function duration(minutes) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    const hourLabel = hours === 1 ? '1 hour' : hours > 1 ? `${hours} hours` : '';
    const minuteLabel = rest === 1 ? '1 minute' : rest > 0 ? `${rest} minutes` : '';
    if (hourLabel && minuteLabel) return `${hourLabel} ${minuteLabel}`;
    return hourLabel || minuteLabel || '0 minutes';
  }

  const clock = (ms) =>
    new Date(ms).toLocaleTimeString('en-US', {
      timeZone: NEPAL,
      hour: 'numeric',
      minute: '2-digit',
    });

  const breaks = [];
  const sessions = [];
  let sessionStart = first;
  for (let i = 1; i < played.length; i++) {
    const prev = Number(played[i - 1].lastPlayed);
    const at = Number(played[i].lastPlayed);
    const gap = at - prev;
    if (gap > BREAK_MS) {
      sessions.push({ from: sessionStart, to: prev, min: Math.round((prev - sessionStart) / 60000) });
      breaks.push({ from: prev, to: at, min: Math.round(gap / 60000) });
      sessionStart = at;
    }
  }
  sessions.push({ from: sessionStart, to: last, min: Math.round((last - sessionStart) / 60000) });

  const spanMin = Math.max(0, Math.round((last - first) / 60000));
  const lines = [
    day === nepalDate(Date.now()) ? `Today, ${day}` : day,
    `${played.length} tracks`,
    `${clock(first)} to ${clock(last)} (${duration(spanMin)} from first start to last start)`,
    `Playing: ${duration(sessions.reduce((sum, session) => sum + session.min, 0))}`,
    '',
    'Played',
  ];

  for (const session of sessions) {
    const range =
      session.from === session.to ? clock(session.from) : `${clock(session.from)} to ${clock(session.to)}`;
    lines.push(`  ${range}, ${duration(session.min)}`);
  }

  lines.push('', breaks.length ? 'Breaks' : 'Breaks: none');

  for (const gap of breaks) {
    lines.push(`  ${clock(gap.from)} to ${clock(gap.to)}, ${duration(gap.min)}`);
  }

  lines.push('');

  for (const entry of played) {
    const plays = Number(entry.plays) || 0;
    lines.push(
      `  ${clock(entry.lastPlayed).padStart(8)}  ${String(plays).padStart(4)}  ${entry.title || 'Unknown'} - ${entry.artists || 'Unknown'}`,
    );
  }

  console.log(lines.join('\n'));
  process.exit(0);
}

let plays = 0;
let earliest = Infinity;
let latest = 0;
const byArtist = new Map();

for (const entry of entries) {
  const count = Number(entry.plays);
  if (!Number.isFinite(count) || count <= 0) continue;
  plays += count;
  const artist = String(entry.artists || 'Unknown').trim() || 'Unknown';
  byArtist.set(artist, (byArtist.get(artist) ?? 0) + count);
  const at = Number(entry.lastPlayed);
  if (Number.isFinite(at) && at > 0) {
    if (at < earliest) earliest = at;
    if (at > latest) latest = at;
  }
}

const totalMinutes = plays * minutesEach;

function splitMinutes(total) {
  let left = total;
  const years = Math.floor(left / MINUTES_PER_YEAR);
  left -= years * MINUTES_PER_YEAR;
  const days = Math.floor(left / MINUTES_PER_DAY);
  left -= days * MINUTES_PER_DAY;
  const hours = Math.floor(left / MINUTES_PER_HOUR);
  left -= hours * MINUTES_PER_HOUR;
  return { years, days, hours, minutes: left };
}

function num(value, digits = 0) {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function amount(value, digits, one, many) {
  const label = value === 1 ? one : many;
  return `${num(value, digits)} ${label}`;
}

function when(ms) {
  if (!Number.isFinite(ms)) return 'unknown';
  return new Date(ms).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function ranked(rows) {
  return rows
    .sort((a, b) => b.plays - a.plays || a.label.localeCompare(b.label))
    .slice(0, topN);
}

const parts = splitMinutes(totalMinutes);
const tracks = entries.filter((entry) => Number(entry.plays) > 0);
const topTracks = ranked(
  tracks.map((entry) => ({
    plays: Number(entry.plays),
    label: `${entry.title || 'Unknown'} - ${entry.artists || 'Unknown'}`,
  })),
);
const topArtists = ranked([...byArtist.entries()].map(([label, count]) => ({ plays: count, label })));

const lines = [
  'Listening stats',
  `file: ${path.relative(root, jsonPath)}`,
  `assumption: ${num(minutesEach, Number.isInteger(minutesEach) ? 0 : 2)} minutes per play`,
  '',
  `Plays: ${num(plays)}`,
  `Tracks: ${num(tracks.length)}`,
  `Artists: ${num(byArtist.size)}`,
  '',
  'Time',
  `  minutes: ${num(totalMinutes, Number.isInteger(totalMinutes) ? 0 : 1)}`,
  `  hours: ${num(totalMinutes / MINUTES_PER_HOUR, 1)}`,
  `  days: ${num(totalMinutes / MINUTES_PER_DAY, 2)}`,
  `  years: ${num(totalMinutes / MINUTES_PER_YEAR, 3)}`,
  '',
  `  ${amount(parts.years, 0, 'year', 'years')}, ${amount(parts.days, 0, 'day', 'days')}, ${amount(parts.hours, 0, 'hour', 'hours')}, ${amount(parts.minutes, Number.isInteger(parts.minutes) ? 0 : 1, 'minute', 'minutes')}`,
  '  A year here is 365.25 days.',
  '',
  'Last play on each track',
  `  earliest: ${when(earliest)}`,
  `  latest: ${when(latest)}`,
];

if (topN > 0) {
  lines.push('', `Top ${topTracks.length} tracks`);
  for (const row of topTracks) {
    const rowMinutes = row.plays * minutesEach;
    lines.push(`  ${num(row.plays).padStart(6)} plays  ${num(rowMinutes, Number.isInteger(rowMinutes) ? 0 : 1).padStart(8)} min  ${row.label}`);
  }
  lines.push('', `Top ${topArtists.length} artists`);
  for (const row of topArtists) {
    const share = plays ? (row.plays / plays) * 100 : 0;
    lines.push(`  ${num(row.plays).padStart(6)} plays  ${num(share, 1).padStart(5)}%  ${row.label}`);
  }
}

console.log(lines.join('\n'));
