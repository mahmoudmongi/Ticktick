/** Turn a bare domain into a clickable absolute URL. */
export const withScheme = (url: string): string => {
  const value = url.trim();
  if (!value) return '';
  return /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
};

export const linkLabel = (url: string): string => url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
