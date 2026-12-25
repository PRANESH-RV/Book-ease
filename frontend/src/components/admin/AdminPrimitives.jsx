import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, LoaderCircle, X } from 'lucide-react';

export function LoadingBlock({ label = 'Loading records…' }) {
  return (
    <div className="flex min-h-40 items-center justify-center gap-3 text-sm font-medium text-slate-500" role="status">
      <LoaderCircle className="animate-spin text-indigo-600" size={19} />
      {label}
    </div>
  );
}

export function ErrorBlock({ message, onRetry }) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-900" role="alert">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 shrink-0" size={18} />
        <div className="flex-1">
          <p className="text-sm font-semibold">{message}</p>
          {onRetry && (
            <button className="mt-3 text-sm font-semibold underline underline-offset-4" onClick={onRetry} type="button">
              Try again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyBlock({ title, message }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center">
      <p className="font-semibold text-slate-900">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">{message}</p>
    </div>
  );
}

export function StatCard({ label, value, detail, icon: Icon, tone = 'indigo' }) {
  const tones = {
    indigo: 'bg-indigo-50 text-indigo-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    rose: 'bg-rose-50 text-rose-700',
    sky: 'bg-sky-50 text-sky-700',
    violet: 'bg-violet-50 text-violet-700',
  };
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value}</p>
          {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
        </div>
        <span className={`flex size-10 items-center justify-center rounded-xl ${tones[tone] || tones.indigo}`}>
          <Icon aria-hidden="true" size={19} />
        </span>
      </div>
    </article>
  );
}

export function StatusBadge({ status }) {
  const styles = {
    PENDING: 'bg-amber-50 text-amber-800 ring-amber-200',
    CONFIRMED: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    CANCELLED: 'bg-slate-100 text-slate-700 ring-slate-200',
    REJECTED: 'bg-rose-50 text-rose-800 ring-rose-200',
    COMPLETED: 'bg-indigo-50 text-indigo-800 ring-indigo-200',
    ACTIVE: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    SUSPENDED: 'bg-amber-50 text-amber-800 ring-amber-200',
    CLOSED: 'bg-slate-100 text-slate-700 ring-slate-200',
    AVAILABLE: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    UNAVAILABLE: 'bg-amber-50 text-amber-800 ring-amber-200',
    INACTIVE: 'bg-slate-100 text-slate-700 ring-slate-200',
  };
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${styles[status] || styles.CANCELLED}`}>
      {String(status || '').replaceAll('_', ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())}
    </span>
  );
}

export function PaginationBar({ count, limit, offset, onChange }) {
  if (count <= limit) return null;
  const first = offset + 1;
  const last = Math.min(offset + limit, count);
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
      <span>{first}–{last} of {count}</span>
      <div className="flex gap-2">
        <button
          aria-label="Previous page"
          className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
          type="button"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          aria-label="Next page"
          className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 disabled:opacity-40"
          disabled={offset + limit >= count}
          onClick={() => onChange(offset + limit)}
          type="button"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, message, confirmLabel, tone = 'indigo', busy, onCancel, onConfirm }) {
  const buttonTone = tone === 'rose'
    ? 'bg-rose-600 hover:bg-rose-700'
    : 'bg-indigo-700 hover:bg-indigo-800';
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/45 p-4" role="presentation">
      <section
        aria-labelledby="admin-confirm-title"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-950" id="admin-confirm-title">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
          </div>
          <button aria-label="Close dialog" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" onClick={onCancel} type="button">
            <X size={18} />
          </button>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={onCancel} type="button">
            Keep
          </button>
          <button className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition disabled:opacity-60 ${buttonTone}`} disabled={busy} onClick={onConfirm} type="button">
            {busy && <LoaderCircle className="animate-spin" size={15} />}
            {confirmLabel || 'Confirm'}
          </button>
        </div>
      </section>
    </div>
  );
}

export function Toast({ toast, onClose }) {
  if (!toast) return null;
  const success = toast.type === 'success';
  const Icon = success ? CheckCircle2 : AlertCircle;
  return (
    <div
      className={`fixed bottom-5 right-5 z-[80] flex max-w-sm items-start gap-3 rounded-2xl border px-4 py-3.5 shadow-xl ${success ? 'border-emerald-200 bg-white text-emerald-900' : 'border-rose-200 bg-white text-rose-900'}`}
      role={success ? 'status' : 'alert'}
    >
      <Icon className={`mt-0.5 shrink-0 ${success ? 'text-emerald-600' : 'text-rose-600'}`} size={18} />
      <p className="flex-1 text-sm font-medium leading-5">{toast.message}</p>
      <button aria-label="Dismiss notification" className="text-slate-400 hover:text-slate-700" onClick={onClose} type="button">
        <X size={16} />
      </button>
    </div>
  );
}
