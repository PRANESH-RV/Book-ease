export default function FormField({
  id,
  label,
  error,
  className = '',
  ...inputProps
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-slate-700" htmlFor={id}>
        {label}
      </label>
      <input
        aria-describedby={error ? `${id}-error` : undefined}
        aria-invalid={Boolean(error)}
        className={`w-full rounded-xl border bg-white px-3.5 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 ${
          error ? 'border-rose-400' : 'border-slate-300'
        } ${className}`}
        id={id}
        name={id}
        {...inputProps}
      />
      {error && (
        <p className="text-sm text-rose-700" id={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
