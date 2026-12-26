/** Short relative stamp for comments: «الآن»، «قبل ٥ د»، «أمس»، ثم التاريخ. */
export const commentStamp = (ts: number, lang: 'ar' | 'en'): string => {
  const ar = lang === 'ar';
  const diff = Date.now() - ts;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return ar ? 'الآن' : 'now';
  if (minutes < 60) return ar ? `قبل ${minutes} د` : `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return ar ? `قبل ${hours} س` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return ar ? 'أمس' : 'yesterday';
  if (days < 7) return ar ? `قبل ${days} يوم` : `${days}d ago`;
  const d = new Date(ts);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};
