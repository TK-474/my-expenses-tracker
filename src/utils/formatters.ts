/**
 * Format currency amount.
 * Fraction digits are set explicitly because some currencies (e.g. PKR)
 * default to zero decimals in Intl and would silently round cents away.
 */
export function formatCurrency(amount: number, currency: string = 'PKR'): string {
  const hasCents = Math.abs(amount % 1) > 0.004;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(amount);
}

/**
 * Format date to readable string
 */
export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

/**
 * Format date to relative time (e.g., "2 days ago")
 */
export function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) return 'just now';
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} minutes ago`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} hours ago`;
  if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)} days ago`;
  
  return formatDate(date);
}


/** "12 Dec" */
export function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(date);
}

/** "Today", "Yesterday", a weekday within the last week, otherwise "12 Dec" */
export function formatDayLabel(date: Date, now: Date = new Date()): string {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - day.getTime()) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff > 1 && diff < 7) {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(date);
  }
  return formatShortDate(date);
}

/** Group heading for a day: "Today", "Yesterday", or "Thursday, 10 Dec" */
export function formatDayHeading(date: Date, now: Date = new Date()): string {
  const label = formatDayLabel(date, now);
  if (label === 'Today' || label === 'Yesterday') return label;
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(date);
}
