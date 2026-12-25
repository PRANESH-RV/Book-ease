import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, CircleCheck, Clock3, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import PageIntro from '../components/PageIntro';
import StatePanel from '../components/StatePanel';
import { useAuth } from '../context/AuthContext';
import { getMyBookings } from '../services/bookings';
import { formatPrice } from '../utils/serviceImages';

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export default function CustomerDashboardPage() {
  const { user } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError(false);
    getMyBookings(controller.signal)
      .then(setBookings)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  const upcoming = useMemo(() => bookings
    .filter((booking) => ['PENDING', 'CONFIRMED'].includes(booking.status) && booking.start_date >= new Date().toISOString().slice(0, 10))
    .sort((first, second) => first.start_date.localeCompare(second.start_date))[0], [bookings]);
  const confirmedCount = bookings.filter((booking) => booking.status === 'CONFIRMED').length;
  const pendingCount = bookings.filter((booking) => booking.status === 'PENDING').length;

  return (
    <main className="mx-auto min-h-[60vh] max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
      <PageIntro description="Your plans, details, and account — all in one place." eyebrow="Your BookEase" title={`Welcome back, ${user.full_name.split(' ')[0]}`} />
      <div className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><span className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><CalendarDays aria-hidden="true" size={19} /></span><p className="mt-5 text-2xl font-bold text-slate-950">{bookings.length}</p><p className="mt-1 text-sm text-slate-500">Total bookings</p></article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><span className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><CircleCheck aria-hidden="true" size={19} /></span><p className="mt-5 text-2xl font-bold text-slate-950">{confirmedCount}</p><p className="mt-1 text-sm text-slate-500">Confirmed</p></article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><span className="flex size-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><Clock3 aria-hidden="true" size={19} /></span><p className="mt-5 text-2xl font-bold text-slate-950">{pendingCount}</p><p className="mt-1 text-sm text-slate-500">Awaiting confirmation</p></article>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-4">
            <div><h2 className="text-lg font-semibold text-slate-950">Your next plan</h2><p className="mt-1 text-sm text-slate-500">A quick look at what is coming up.</p></div>
            <Link className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:text-indigo-800" to="/bookings">All bookings <ArrowRight aria-hidden="true" size={15} /></Link>
          </div>
          <div className="mt-5">
            {isLoading ? <div aria-label="Loading your bookings" className="h-32 animate-pulse rounded-xl bg-slate-100" role="status" /> : error ? (
              <StatePanel description="Your booking details could not be loaded." onRetry={() => setReload((value) => value + 1)} title="Unable to load your plans" />
            ) : upcoming ? (
              <div className="rounded-xl bg-gradient-to-r from-indigo-50 to-slate-50 p-5 sm:flex sm:items-center sm:justify-between">
                <div><p className="text-xs font-bold uppercase tracking-wide text-indigo-700">{upcoming.booking_category.replaceAll('_', ' ')}</p><h3 className="mt-2 text-lg font-semibold text-slate-950">{upcoming.service.business_name}</h3><p className="mt-1 text-sm text-slate-600">{dateFormat.format(new Date(`${upcoming.start_date}T12:00:00`))}{upcoming.start_time ? ` · ${upcoming.start_time.slice(0, 5)}` : ''}</p></div>
                <div className="mt-4 sm:mt-0 sm:text-right"><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${upcoming.status === 'CONFIRMED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{upcoming.status.toLowerCase()}</span><p className="mt-3 font-semibold text-slate-950">{formatPrice(upcoming.total_price, upcoming.currency)}</p></div>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 px-5 py-8 text-center"><p className="font-semibold text-slate-900">Nothing on the calendar yet</p><p className="mt-1 text-sm text-slate-500">Find a place for your next plan.</p><Link className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-indigo-700" to="/services">Explore services <ArrowRight aria-hidden="true" size={15} /></Link></div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-950">Account shortcuts</h2>
          <p className="mt-1 text-sm text-slate-500">Keep your details up to date.</p>
          <div className="mt-5 space-y-3">
            <Link className="flex items-center justify-between rounded-xl border border-slate-200 p-4 transition hover:border-indigo-200 hover:bg-indigo-50/50" to="/profile"><span className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><UserRound aria-hidden="true" size={17} /></span><span><span className="block text-sm font-semibold text-slate-900">Your profile</span><span className="mt-0.5 block text-xs text-slate-500">Contact details and password</span></span></span><ArrowRight aria-hidden="true" className="text-slate-400" size={17} /></Link>
            <Link className="flex items-center justify-between rounded-xl border border-slate-200 p-4 transition hover:border-indigo-200 hover:bg-indigo-50/50" to="/bookings"><span className="flex items-center gap-3"><span className="flex size-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700"><CalendarDays aria-hidden="true" size={17} /></span><span><span className="block text-sm font-semibold text-slate-900">Booking history</span><span className="mt-0.5 block text-xs text-slate-500">View and manage your plans</span></span></span><ArrowRight aria-hidden="true" className="text-slate-400" size={17} /></Link>
          </div>
        </section>
      </div>
    </main>
  );
}
