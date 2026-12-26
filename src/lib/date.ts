export const pad2 = (n: number) => String(n).padStart(2, '0');

export const toKey = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

export const fromKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const todayKey = () => toKey(new Date());

export const addDays = (key: string, n: number) => {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return toKey(d);
};

export const addMonths = (key: string, n: number) => {
  const d = fromKey(key);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toKey(d);
};

export const diffDays = (a: string, b: string) =>
  Math.round((fromKey(a).getTime() - fromKey(b).getTime()) / 86_400_000);

export const startOfWeek = (key: string, weekStart: 0 | 6) => {
  const d = fromKey(key);
  const delta = (d.getDay() - weekStart + 7) % 7;
  return addDays(key, -delta);
};

export const monthMatrix = (year: number, month: number, weekStart: 0 | 6) => {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() - weekStart + 7) % 7;
  const start = addDays(toKey(first), -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
};

const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const AR_DAYS_SHORT = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EN_DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const monthName = (month: number, lang: 'ar' | 'en') => (lang === 'ar' ? AR_MONTHS : EN_MONTHS)[month];
export const dayName = (day: number, lang: 'ar' | 'en', short = false) =>
  (lang === 'ar' ? (short ? AR_DAYS_SHORT : AR_DAYS) : short ? EN_DAYS_SHORT : EN_DAYS)[day];
export const allDayNames = (lang: 'ar' | 'en', short = false) =>
  (lang === 'ar' ? (short ? AR_DAYS_SHORT : AR_DAYS) : short ? EN_DAYS_SHORT : EN_DAYS).slice();

export const fmtDate = (key: string, lang: 'ar' | 'en', withWeekday = true) => {
  const d = fromKey(key);
  const base = `${d.getDate()} ${monthName(d.getMonth(), lang)}`;
  return withWeekday ? `${dayName(d.getDay(), lang)}، ${base}` : base;
};

/** Compact day + month, for chips. */
export const shortDate = (key: string, lang: 'ar' | 'en') => {
  const d = fromKey(key);
  return `${d.getDate()} ${monthName(d.getMonth(), lang)}`;
};

export const fmtDateLong = (key: string, lang: 'ar' | 'en') => {
  const d = fromKey(key);
  return `${dayName(d.getDay(), lang)}، ${d.getDate()} ${monthName(d.getMonth(), lang)} ${d.getFullYear()}`;
};

export const relativeDay = (key: string, lang: 'ar' | 'en') => {
  const diff = diffDays(key, todayKey());
  if (lang === 'ar') {
    if (diff === 0) return 'اليوم';
    if (diff === 1) return 'غدًا';
    if (diff === 2) return 'بعد غد';
    if (diff === -1) return 'أمس';
  } else {
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === 2) return 'Day after tomorrow';
    if (diff === -1) return 'Yesterday';
  }
  return fmtDate(key, lang);
};

export const fmtTime = (time: string, lang: 'ar' | 'en') => {
  const [h, m] = time.split(':').map(Number);
  const suffix = h < 12 ? (lang === 'ar' ? 'ص' : 'AM') : lang === 'ar' ? 'م' : 'PM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${pad2(m)} ${suffix}`;
};

/** Shifts an HH:MM time by minutes, wrapping around midnight. */
export const addMinutes = (time: string, minutes: number) => {
  const [h, m] = time.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time;
  const total = ((h * 60 + m + minutes) % 1440 + 1440) % 1440;
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
};

/** End time of a task that starts at `time` and lasts `duration` minutes. */
export const endTime = (time: string | null, duration: number | undefined) =>
  time && duration ? addMinutes(time, duration) : null;

export const fmtDuration = (mins: number, lang: 'ar' | 'en') => {
  if (mins < 60) return lang === 'ar' ? `${mins} د` : `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (m === 0) return lang === 'ar' ? `${h} س` : `${h}h`;
  return lang === 'ar' ? `${h} س ${m} د` : `${h}h ${m}m`;
};

export const weekdayIndex = (name: string | undefined) => {
  if (!name) return -1;
  const n = name.trim().toLowerCase();
  const ar = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const arAlt = ['احد', 'اثنين', 'ثلاثاء', 'اربعاء', 'خميس', 'جمعة', 'سبت'];
  const en = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const enShort = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  let i = ar.indexOf(name.trim());
  if (i < 0) i = arAlt.indexOf(n);
  if (i < 0) i = en.indexOf(n);
  if (i < 0) i = enShort.indexOf(n.slice(0, 3));
  return i;
};

export const nextWeekday = (from: string, target: number, weekdaysOnly = false) => {
  let key = addDays(from, 1);
  for (let i = 0; i < 14; i++) {
    const dayOfWeek = fromKey(key).getDay();
    if (dayOfWeek === target && !(weekdaysOnly && (dayOfWeek === 0 || dayOfWeek === 6))) return key;
    key = addDays(key, 1);
  }
  return key;
};

/** Every day a task occupies: its start..due range, or just the due day. */
export const taskDays = (task: { due?: string | null; start?: string | null }): string[] => {
  const { due, start } = task;
  if (!due) return start ? [start] : [];
  if (!start || start >= due) return [due];
  const days: string[] = [];
  let key = start;
  for (let i = 0; key <= due && i < 366; i++) {
    days.push(key);
    key = addDays(key, 1);
  }
  return days;
};
