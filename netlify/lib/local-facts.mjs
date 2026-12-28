// Facts the AI must not guess: whether a business is open right now, and how far away it is.
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_RE = '(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*';
const TIME_RE = '(?:\\d{1,2}(?::\\d{0,2})?\\s*(?:am|pm)|midnight|noon)';

function toMinutes(t) {
  if (t === 'midnight') return 0;
  if (t === 'noon') return 720;
  const m = t.match(/^(\d{1,2})(?::(\d{0,2}))?\s*(am|pm)$/);
  return (Number(m[1]) % 12) * 60 + Number(m[2] || 0) + (m[3] === 'pm' ? 720 : 0);
}

function parseDays(text) {
  if (/daily|every ?day|7 days/.test(text)) return [0, 1, 2, 3, 4, 5, 6];
  const out = new Set();
  for (const m of text.matchAll(new RegExp(`(${DAY_RE})(?:\\s*-\\s*(${DAY_RE}))?`, 'g'))) {
    const a = DAYS.indexOf(m[1].slice(0, 3));
    const b = m[2] ? DAYS.indexOf(m[2].slice(0, 3)) : a;
    for (let d = a; ; d = (d + 1) % 7) { out.add(d); if (d === b) break; }
  }
  return [...out];
}

// "Mon-Thurs: 9am-6pm, Fri & Sat: 9am-7pm" -> [{day, start, end}] in minutes. null when it can't be read reliably.
export function parseHours(hours) {
  const s = String(hours || '').toLowerCase().replace(/[\u2010-\u2015]/g, '-').replace(/\s+/g, ' ');
  if (!s || /season|varies|booking|appointment/.test(s)) return null;
  const slots = [];
  let from = 0;
  for (const m of s.matchAll(new RegExp(`(${TIME_RE})\\s*(?:-|to)\\s*(${TIME_RE})`, 'g'))) {
    // Text such as "sat-sun: closed" can sit in front of the next range; only the part after it applies.
    const days = parseDays(s.slice(from, m.index).split('closed').pop());
    if (!days.length) return null;
    const start = toMinutes(m[1]);
    let end = toMinutes(m[2]);
    if (end <= start) end += 1440;
    days.forEach((day) => slots.push({ day, start, end }));
    from = m.index + m[0].length;
  }
  return slots.length ? slots : null;
}

const clock = (min) => {
  const m = min % 1440, h = Math.floor(m / 60);
  if (m === 0) return 'midnight';
  if (m === 720) return 'noon';
  return `${h % 12 || 12}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`;
};

export function shoreNow(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', month: 'long', day: 'numeric',
  }).formatToParts(date).map((x) => [x.type, x.value]));
  const day = DAYS.indexOf(p.weekday.toLowerCase());
  const minutes = Number(p.hour) * 60 + Number(p.minute);
  return { day, minutes, label: `${DAY_NAMES[day]}, ${p.month} ${p.day}, ${clock(minutes)}` };
}

export function openStatus(hours, now) {
  const slots = parseHours(hours);
  if (!slots) return { state: 'unknown', text: '' };
  for (const s of slots) {
    const t = now.minutes + ((now.day - s.day + 7) % 7) * 1440;
    if (t >= s.start && t < s.end) {
      return { state: 'open', text: s.end - s.start === 1440 ? 'Open 24 hours' : `Open until ${clock(s.end)}` };
    }
  }
  let best = null;
  for (const s of slots) {
    let wait = ((s.day - now.day + 7) % 7) * 1440 + s.start - now.minutes;
    if (wait <= 0) wait += 7 * 1440;
    if (!best || wait < best.wait) best = { wait, s };
  }
  const ahead = Math.floor((now.minutes + best.wait) / 1440);
  const when = ahead === 0 ? 'today' : ahead === 1 ? 'tomorrow' : DAY_NAMES[best.s.day];
  return { state: 'closed', text: `Closed now, opens ${when} at ${clock(best.s.start)}` };
}

const TOWNS = {
  'northfield': [39.3704, -74.5502], 'linwood': [39.3398, -74.5752], 'somers point': [39.3176, -74.5946],
  'egg harbor township': [39.3773, -74.6123], 'margate': [39.3279, -74.5035], 'margate city': [39.3279, -74.5035],
  'ventnor': [39.3404, -74.4774], 'ventnor city': [39.3404, -74.4774], 'longport': [39.3143, -74.5249],
  'atlantic city': [39.3643, -74.4229], 'brigantine': [39.4101, -74.3646], 'absecon': [39.4284, -74.4957],
  'pleasantville': [39.3898, -74.5241], 'galloway': [39.4784, -74.5461], 'mays landing': [39.4523, -74.7277],
  'hammonton': [39.6365, -74.8024], 'egg harbor city': [39.5287, -74.6479], 'ocean city': [39.2776, -74.5746],
  'marmora': [39.2665, -74.6457], 'upper township': [39.2048, -74.7239], 'sea isle city': [39.1534, -74.6929],
  'avalon': [39.1012, -74.7177], 'stone harbor': [39.0509, -74.7577], 'cape may court house': [39.0826, -74.8238],
  'wildwood': [38.9918, -74.8149], 'north wildwood': [39.0007, -74.7993], 'cape may': [38.9351, -74.9060],
};
const title = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());
export const townCoords = (town) => TOWNS[String(town || '').trim().toLowerCase()] || null;

export function townInText(text) {
  const s = ` ${String(text).toLowerCase().replace(/\beht\b/g, 'egg harbor township').replace(/[^a-z]+/g, ' ')} `;
  const hit = Object.keys(TOWNS).sort((a, b) => b.length - a.length).find((t) => s.includes(` ${t} `));
  return hit ? { coords: TOWNS[hit], label: title(hit) } : null;
}

export function miles(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin((b[0] - a[0]) * r / 2) ** 2
    + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2;
  return 7918 * Math.asin(Math.sqrt(h));
}
