import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle } from 'lucide-react';
import { humanizeLabel, getStatusColorClass } from '../../lib/format.ts';

export const INPUT_CLS =
  'w-full rounded-lg border border-[#DADCE0] dark:border-[#5F6368]/60 bg-white dark:bg-[#202124] px-3 py-2 text-sm text-[#202124] dark:text-[#E8EAED] placeholder:text-[#80868B] dark:placeholder:text-[#9AA0A6]/70 focus:outline-none focus:ring-2 focus:ring-[#1A73E8]/25 dark:focus:ring-[#8AB4F8]/30 focus:border-[#1A73E8] dark:focus:border-[#8AB4F8] transition-all';

export const LABEL_CLS = 'block text-xs font-medium text-[#5F6368] dark:text-[#BDC1C6] mb-1.5';

export const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#1A73E8] hover:bg-[#1765CC] disabled:opacity-50 px-4 py-2 text-sm font-medium text-white shadow-sm hover:shadow active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer';

export const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-[#DADCE0] dark:border-[#5F6368]/60 bg-white dark:bg-[#292A2D] hover:bg-[#F1F3F4] dark:hover:bg-[#35363A] disabled:opacity-50 px-4 py-2 text-sm font-medium text-[#202124] dark:text-[#E8EAED] transition-all whitespace-nowrap shrink-0 cursor-pointer';

export const BTN_DANGER =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[#D93025] hover:bg-[#B31412] disabled:opacity-50 px-4 py-2 text-sm font-medium text-white transition-all whitespace-nowrap shrink-0 cursor-pointer';

export const CARD_CLS =
  'rounded-xl border border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] shadow-[0_1px_2px_rgba(60,64,67,0.08)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.45)]';

export function PageHeader({
  title,
  description,
  actions,
  accentLabel,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  accentLabel?: string;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
      <div>
        {accentLabel && (
          <p
            className="text-xs font-medium tracking-wide mb-1"
            style={{ color: 'var(--mod-accent)' }}
          >
            {accentLabel}
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-[#202124] dark:text-[#E8EAED] text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[#5F6368] dark:text-[#9AA0A6]">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center flex-wrap gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function StatusText({ status, className = '' }: { status: string; className?: string }) {
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${getStatusColorClass(status)} ${className}`}>
      {humanizeLabel(status)}
    </span>
  );
}

export function Avatar({
  src,
  name,
  size = 'md',
}: {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeCls =
    size === 'sm' ? 'h-7 w-7 text-xs' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-9 w-9 text-xs';
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        className={`${sizeCls} rounded-full object-cover object-top shrink-0 border border-[#DADCE0] dark:border-[#5F6368]`}
      />
    );
  }
  return (
    <div
      className={`${sizeCls} rounded-full bg-[#E8F0FE] dark:bg-[#1A73E8]/25 text-[#1A73E8] dark:text-[#8AB4F8] font-semibold flex items-center justify-center shrink-0`}
    >
      {initials}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#202124]/45 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-xl border border-[#DADCE0] dark:border-[#3C4043] bg-white dark:bg-[#292A2D] shadow-2xl`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#DADCE0] dark:border-[#3C4043]">
              <div>
                <h2 id="modal-title" className="text-lg font-semibold text-[#202124] dark:text-[#E8EAED]">
                  {title}
                </h2>
                {subtitle && <p className="text-xs text-[#5F6368] dark:text-[#9AA0A6] mt-0.5">{subtitle}</p>}
              </div>
              <button
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 rounded-full text-[#5F6368] hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:text-[#E8EAED] hover:bg-[#F1F3F4] dark:hover:bg-[#35363A] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-6 py-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  destructive = true,
  onConfirm,
  onCancel,
  loading = false,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <div className="flex items-start gap-3">
        {destructive && (
          <div className="p-2 rounded-full bg-[#FCE8E6] dark:bg-[#EA4335]/15 text-[#D93025] dark:text-[#F28B82] shrink-0">
            <AlertTriangle className="h-5 w-5" />
          </div>
        )}
        <p className="text-sm text-[#5F6368] dark:text-[#BDC1C6] leading-relaxed">{message}</p>
      </div>
      <div className="flex justify-end gap-2 mt-6">
        <button onClick={onCancel} className={BTN_SECONDARY} disabled={loading}>
          Cancel
        </button>
        <button
          onClick={onConfirm}
          className={destructive ? BTN_DANGER : BTN_PRIMARY}
          disabled={loading}
        >
          {loading ? 'Processing…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none" className="mb-4">
        <rect x="10" y="14" width="44" height="36" rx="6" stroke="#DADCE0" strokeWidth="2" />
        <path d="M10 24H54" stroke="#DADCE0" strokeWidth="2" />
        <circle cx="17" cy="19" r="2" fill="#EA4335" />
        <circle cx="24" cy="19" r="2" fill="#FBBC04" />
        <circle cx="31" cy="19" r="2" fill="#34A853" />
        <rect x="18" y="31" width="18" height="4" rx="2" fill="#4285F4" opacity="0.7" />
        <rect x="18" y="39" width="28" height="4" rx="2" fill="#DADCE0" />
      </svg>
      <h3 className="text-base font-semibold text-[#202124] dark:text-[#E8EAED]">{title}</h3>
      <p className="mt-1 text-sm text-[#5F6368] dark:text-[#9AA0A6] max-w-sm">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-[#E8EAED] dark:divide-[#3C4043]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-3.5">
          <div className="h-4 w-1/4 rounded cf-skeleton" />
          <div className="h-4 w-1/5 rounded cf-skeleton" />
          <div className="h-4 w-1/6 rounded cf-skeleton" />
          <div className="h-4 w-1/6 rounded cf-skeleton ml-auto" />
        </div>
      ))}
    </div>
  );
}
