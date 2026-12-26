import { format, parseISO, isValid } from 'date-fns';
import type { CurrencyCode } from '../types/index.ts';

export function formatMoney(
  amountUsd: number,
  currency: CurrencyCode,
  usdToInrRate: number,
  compact = false
): string {
  const safeAmount = Number.isFinite(amountUsd) ? amountUsd : 0;
  const converted = currency === 'INR' ? safeAmount * usdToInrRate : safeAmount;

  if (compact) {
    if (currency === 'INR') {
      if (converted >= 10000000) return `₹${(converted / 10000000).toFixed(2)}Cr`;
      if (converted >= 100000) return `₹${(converted / 100000).toFixed(1)}L`;
      if (converted >= 1000) return `₹${(converted / 1000).toFixed(0)}k`;
      return `₹${Math.round(converted).toLocaleString('en-IN')}`;
    }
    if (converted >= 1000000) return `$${(converted / 1000000).toFixed(2)}M`;
    if (converted >= 1000) return `$${(converted / 1000).toFixed(1)}k`;
    return `$${Math.round(converted).toLocaleString('en-US')}`;
  }

  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(converted);
}

export function convertUsdValue(amountUsd: number, currency: CurrencyCode, rate: number): number {
  return Math.round((currency === 'INR' ? amountUsd * rate : amountUsd) * 100) / 100;
}

export function formatDate(dateStr?: string | null, pattern = 'MMM d, yyyy'): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) {
    const fallback = new Date(dateStr);
    return isValid(fallback) ? format(fallback, pattern) : dateStr;
  }
  return format(parsed, pattern);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function humanizeLabel(value: string): string {
  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .replace('Ui Ux', 'UI/UX')
    .replace('Ai ', 'AI ');
}

export function getStatusColorClass(status: string): string {
  switch (status) {
    case 'COMPLETED':
    case 'CONVERTED':
    case 'ACTIVE':
      return 'text-[#1E8E3E] dark:text-[#81C995]';
    case 'IN_PROGRESS':
    case 'UNDER_REVIEW':
    case 'IN_REVIEW':
    case 'PROPOSAL_SENT':
    case 'CONTACTED':
      return 'text-[#1A73E8] dark:text-[#8AB4F8]';
    case 'FOLLOW_UP_REQUIRED':
    case 'ON_HOLD':
    case 'PENDING':
    case 'MEDIUM':
    case 'NEW':
      return 'text-[#B06000] dark:text-[#FDD663]';
    case 'OVERDUE':
    case 'DELAYED':
    case 'REJECTED':
    case 'CRITICAL':
    case 'HIGH':
      return 'text-[#D93025] dark:text-[#F28B82]';
    default:
      return 'text-[#5F6368] dark:text-[#9AA0A6]';
  }
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replaceAll('"', '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
