import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function AuthLayout({ title, description, children }) {
  return (
    <main className="min-h-screen bg-stone-50 text-slate-900">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
        <Link className="text-xl font-bold tracking-tight text-indigo-700" to="/">
          BookEase
        </Link>
        <Link className="text-sm font-medium text-slate-600 hover:text-indigo-700" to="/">
          Back to services
        </Link>
      </header>
      <div className="mx-auto grid min-h-[calc(100vh-80px)] max-w-7xl items-center gap-12 px-6 py-10 lg:grid-cols-2">
        <section className="hidden max-w-xl lg:block">
          <span className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-800">
            <CalendarDays aria-hidden="true" size={16} />
            Booking made simple
          </span>
          <h1 className="mt-7 text-5xl font-semibold leading-tight tracking-tight">
            A better way to
            <span className="block text-indigo-700">make plans.</span>
          </h1>
          <p className="mt-5 text-lg leading-8 text-slate-600">
            Manage your appointments, stays, and events in one secure place.
          </p>
        </section>
        <section className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
          <div className="mt-7">{children}</div>
        </section>
      </div>
    </main>
  );
}
