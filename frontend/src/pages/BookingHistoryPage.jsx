import { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import PageIntro from '../components/PageIntro';
import StatePanel from '../components/StatePanel';
import { cancelBooking, getMyBookings } from '../services/bookings';
import { getApiErrorMessage } from '../utils/apiErrors';
import { formatPrice } from '../utils/serviceImages';

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', year: 'numeric' });

function mayCancel(booking) {
  const todayInServiceTimeZone = new Intl.DateTimeFormat('en-CA', {
    timeZone: booking.time_zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return ['PENDING', 'CONFIRMED'].includes(booking.status)
    && booking.start_date > todayInServiceTimeZone;
}

export default function BookingHistoryPage() {
  const [searchParams] = useSearchParams();
  const [bookings, setBookings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [cancellingId, setCancellingId] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    getMyBookings(controller.signal)
      .then(setBookings)
      .catch(() => {
        if (!controller.signal.aborted) setError('We could not load your booking history.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [reload]);

  async function handleCancel(bookingId) {
    setActionError('');
    setCancellingId(bookingId);
    try {
      await cancelBooking(bookingId);
      setReload((value) => value + 1);
    } catch (requestError) {
      setActionError(getApiErrorMessage(requestError, 'This booking could not be cancelled.'));
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <main className="mx-auto min-h-[60vh] max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
      <PageIntro description="See upcoming plans, past visits, and reservation updates." eyebrow="All your plans" title="Booking history">
        <Link className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800" to="/services">Find a place <ArrowRight aria-hidden="true" size={16} /></Link>
      </PageIntro>
      {searchParams.get('created') === '1' && (
        <p className="mb-5 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          Your reservation is confirmed.
          {searchParams.get('reference') && <span className="ml-1 font-semibold">Booking reference: {searchParams.get('reference')}</span>}
        </p>
      )}
      {actionError && <p className="mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{actionError}</p>}
      <p className="mb-5 text-sm text-slate-500">You can cancel a pending or confirmed booking until its scheduled start date in the service’s local time zone.</p>
      {isLoading ? (
        <div aria-label="Loading booking history" className="space-y-4" role="status">{[0, 1, 2].map((item) => <div className="h-36 animate-pulse rounded-2xl bg-slate-100" key={item} />)}<span className="sr-only">Loading bookings…</span></div>
      ) : error ? (
        <StatePanel description={error} onRetry={() => setReload((value) => value + 1)} title="Booking history unavailable" />
      ) : bookings.length ? (
        <div className="space-y-4">
          {bookings.map((booking) => (
            <article className="grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-[1fr_auto] sm:items-center sm:p-6" key={booking.id}>
              <div className="flex items-start gap-4">
                <span className="hidden size-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 sm:flex"><CalendarDays aria-hidden="true" size={20} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-indigo-700">{booking.booking_category.replaceAll('_', ' ')}</p>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${booking.status === 'CONFIRMED' ? 'bg-emerald-50 text-emerald-700' : booking.status === 'PENDING' ? 'bg-amber-50 text-amber-700' : booking.status === 'CANCELLED' ? 'bg-slate-100 text-slate-600' : 'bg-rose-50 text-rose-700'}`}>{booking.status.toLowerCase()}</span>
                  </div>
                  <h2 className="mt-2 truncate text-lg font-semibold text-slate-950"><Link className="hover:text-indigo-700" to={`/services/${booking.service.id}`}>{booking.service.business_name}</Link></h2>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500"><MapPin aria-hidden="true" size={14} /> {booking.service.city}</p>
                  <p className="mt-3 text-sm font-medium text-slate-700">{dateFormat.format(new Date(`${booking.start_date}T12:00:00`))}{booking.end_date && booking.end_date !== booking.start_date ? ` – ${dateFormat.format(new Date(`${booking.end_date}T12:00:00`))}` : ''}{booking.start_time ? ` · ${booking.start_time.slice(0, 5)}` : ''}</p>
                  <p className="mt-1 text-xs text-slate-500">Reference: {booking.reference}</p>
                  {(booking.barber_offering_name || booking.hotel_room_type_name || booking.event_type) && <p className="mt-1 text-sm text-slate-500">{booking.barber_offering_name || booking.hotel_room_type_name || booking.event_type}{booking.number_of_guests > 1 ? ` · ${booking.number_of_guests} guests` : ''}</p>}
                </div>
              </div>
              <div className="flex items-center justify-between gap-5 border-t border-slate-100 pt-4 sm:block sm:border-0 sm:pt-0 sm:text-right">
                <p className="text-lg font-bold text-slate-950">{formatPrice(booking.total_price, booking.currency)}</p>
                {mayCancel(booking) && <button className="mt-2 text-sm font-semibold text-rose-700 transition hover:text-rose-800 disabled:opacity-50" disabled={cancellingId === booking.id} onClick={() => handleCancel(booking.id)} type="button">{cancellingId === booking.id ? 'Cancelling…' : 'Cancel booking'}</button>}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm"><CalendarDays aria-hidden="true" size={21} /></span>
          <h2 className="mt-4 text-lg font-semibold text-slate-950">Your story starts here</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-600">Your booking requests will appear here. Find a place for the next thing you’re looking forward to.</p>
          <Link className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800" to="/services">Explore services <ArrowRight aria-hidden="true" size={15} /></Link>
        </div>
      )}
    </main>
  );
}
