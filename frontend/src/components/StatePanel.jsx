import { AlertCircle, SearchX } from 'lucide-react';

export default function StatePanel({ title, description, onRetry, empty = false }) {
  const Icon = empty ? SearchX : AlertCircle;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
      <span className={`mx-auto flex size-12 items-center justify-center rounded-full ${empty ? 'bg-slate-100 text-slate-500' : 'bg-rose-50 text-rose-700'}`}>
        <Icon aria-hidden="true" size={21} />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-slate-950">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">{description}</p>
      {onRetry && (
        <button className="mt-5 rounded-full bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-800" onClick={onRetry} type="button">
          Try again
        </button>
      )}
    </div>
  );
}
