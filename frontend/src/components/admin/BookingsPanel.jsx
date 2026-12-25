import { CalendarDays, Check, Eye, Search, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { getAdminBookings, updateAdminBooking } from '../../services/admin';
import { getApiErrorMessage } from '../../utils/apiErrors';
import {
  ConfirmDialog,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PaginationBar,
  StatusBadge,
} from './AdminPrimitives';

const categoryNames = {
  barber_shop: 'Barber shop',
  hotel: 'Hotel',
  function_hall: 'Function hall',
};

const categoryLabel = (booking) => booking.service.category || categoryNames[booking.booking_category];

function formatDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${value}T12:00:00`));
}

function formatTime(value) {
  if (!value) return '';
  const [hours, minutes] = value.split(':');
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, Number(hours), Number(minutes)));
}

function formatAmount(value, currency) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value));
  } catch {
    return `${value} ${currency}`;
  }
}

const actionLabels = {
  confirm: 'Confirm booking',
  reject: 'Reject booking',
  cancel: 'Cancel booking',
  complete: 'Mark completed',
};

export default function BookingsPanel({ initialSearch = '', onNotify, onChanged }) {
  const [bookings, setBookings] = useState([]);
  const [count, setCount] = useState(0);
  const [filters, setFilters] = useState({ search: initialSearch, booking_category: '', status: '' });
  const [appliedFilters, setAppliedFilters] = useState(initialSearch ? { search: initialSearch } : {});
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const limit = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const page = await getAdminBookings({ ...appliedFilters, limit, offset });
      setBookings(page.results || []);
      setCount(page.count || 0);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Bookings could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, offset]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (initialSearch) {
      setFilters({ search: initialSearch, booking_category: '', status: '' });
      setAppliedFilters({ search: initialSearch });
      setOffset(0);
    }
  }, [initialSearch]);

  function applyFilters(event) {
    event.preventDefault();
    setOffset(0);
    setAppliedFilters({ ...filters });
  }

  async function runAction() {
    if (!confirming) return;
    setBusy(true);
    try {
      await updateAdminBooking(confirming.booking.id, confirming.action);
      setConfirming(null);
      setSelected(null);
      await load();
      onChanged();
      onNotify({ type: 'success', message: `${actionLabels[confirming.action]} successful.` });
    } catch (requestError) {
      setConfirming(null);
      onNotify({ type: 'error', message: getApiErrorMessage(requestError, 'The booking could not be updated.') });
    } finally {
      setBusy(false);
    }
  }

  function actionButtons(booking) {
    if (booking.status === 'PENDING') {
      return [
        { action: 'confirm', label: 'Confirm', icon: Check, tone: 'text-emerald-700 hover:bg-emerald-50' },
        { action: 'reject', label: 'Reject', icon: XCircle, tone: 'text-rose-700 hover:bg-rose-50' },
        { action: 'cancel', label: 'Cancel', icon: XCircle, tone: 'text-slate-600 hover:bg-slate-100' },
      ];
    }
    if (booking.status === 'CONFIRMED') {
      return [
        { action: 'complete', label: 'Complete', icon: Check, tone: 'text-indigo-700 hover:bg-indigo-50' },
        { action: 'cancel', label: 'Cancel', icon: XCircle, tone: 'text-rose-700 hover:bg-rose-50' },
      ];
    }
    return [];
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-slate-950">Bookings</h2>
        <p className="mt-1 text-sm text-slate-500">Search reservations, review customer details, and manage booking status.</p>
      </div>

      <form className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_190px_190px_auto]" onSubmit={applyFilters}>
        <label className="relative block">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
          <input className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Customer, service, city, reference" value={filters.search} />
        </label>
        <select aria-label="Filter by category" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700" onChange={(event) => setFilters((current) => ({ ...current, booking_category: event.target.value }))} value={filters.booking_category}>
          <option value="">All categories</option><option value="barber_shop">Barber shop</option><option value="hotel">Hotel</option><option value="function_hall">Function hall</option>
        </select>
        <select aria-label="Filter by booking status" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700" onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))} value={filters.status}>
          <option value="">All statuses</option><option value="PENDING">Pending</option><option value="CONFIRMED">Confirmed</option><option value="CANCELLED">Cancelled</option><option value="REJECTED">Rejected</option><option value="COMPLETED">Completed</option>
        </select>
        <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50" type="submit">Apply filters</button>
      </form>

      {error && <ErrorBlock message={error} onRetry={load} />}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <p className="text-sm font-semibold text-slate-900">{count.toLocaleString()} bookings</p>
          <span className="text-xs text-slate-500">Actions are recorded in the audit log</span>
        </div>
        {loading ? <LoadingBlock label="Loading reservations…" /> : bookings.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-3 font-semibold">Reference / customer</th><th className="px-5 py-3 font-semibold">Service</th><th className="px-5 py-3 font-semibold">Booking date</th><th className="px-5 py-3 font-semibold">Amount</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((booking) => (
                  <tr className="hover:bg-slate-50/70" key={booking.id}>
                    <td className="px-5 py-3.5">
                      <button className="text-left" onClick={() => setSelected(booking)} type="button">
                        <p className="font-mono text-xs font-semibold text-indigo-700">{String(booking.reference).slice(0, 13)}…</p>
                        <p className="mt-1 font-semibold text-slate-900">{booking.customer.full_name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{booking.customer.email}</p>
                      </button>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{booking.service.business_name}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{categoryLabel(booking)} · {booking.service.city}</p>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-slate-600">
                      <span className="inline-flex items-center gap-1.5"><CalendarDays className="text-slate-400" size={14} />{formatDate(booking.start_date)}</span>
                      {booking.start_time && <p className="mt-1 pl-5 text-xs text-slate-500">{formatTime(booking.start_time)}{booking.end_time ? ` – ${formatTime(booking.end_time)}` : ''}</p>}
                      {booking.end_date && booking.end_date !== booking.start_date && <p className="mt-1 pl-5 text-xs text-slate-500">to {formatDate(booking.end_date)}</p>}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-800">{formatAmount(booking.total_price, booking.currency)}</td>
                    <td className="px-5 py-3.5"><StatusBadge status={booking.status} /></td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1">
                        <button aria-label="View booking details" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" onClick={() => setSelected(booking)} type="button"><Eye size={16} /></button>
                        {actionButtons(booking).map(({ action, label, icon: Icon, tone }) => (
                          <button className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition ${tone}`} key={action} onClick={() => setConfirming({ booking, action })} type="button">
                            <span className="inline-flex items-center gap-1"><Icon size={14} />{label}</span>
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationBar count={count} limit={limit} offset={offset} onChange={setOffset} />
          </div>
        ) : (
          <div className="p-5"><EmptyBlock message="Try a different search or filter to find reservations." title="No bookings found" /></div>
        )}
      </section>

      {selected && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
          <section aria-labelledby="booking-details-title" aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" role="dialog">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-700">Booking details</p><h3 className="mt-1 text-xl font-semibold text-slate-950" id="booking-details-title">{selected.service.business_name}</h3><p className="mt-1 font-mono text-xs text-slate-500">{selected.reference}</p></div>
              <button aria-label="Close booking details" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={() => setSelected(null)} type="button"><XCircle size={19} /></button>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-2"><StatusBadge status={selected.status} /><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{categoryLabel(selected)}</span></div>
            <dl className="mt-5 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
              <div><dt className="text-xs font-medium uppercase text-slate-500">Customer</dt><dd className="mt-1 font-semibold text-slate-900">{selected.customer.full_name}</dd><dd className="text-sm text-slate-600">{selected.customer.email}</dd><dd className="text-sm text-slate-600">{selected.customer.phone_number || 'No phone number'}</dd></div>
              <div><dt className="text-xs font-medium uppercase text-slate-500">Service</dt><dd className="mt-1 font-semibold text-slate-900">{selected.service.business_name}</dd><dd className="text-sm text-slate-600">{selected.service.city} · {selected.service.category}</dd></div>
              <div><dt className="text-xs font-medium uppercase text-slate-500">Date</dt><dd className="mt-1 font-semibold text-slate-900">{formatDate(selected.start_date)}{selected.end_date && selected.end_date !== selected.start_date ? ` – ${formatDate(selected.end_date)}` : ''}</dd><dd className="text-sm text-slate-600">{selected.start_time ? `${formatTime(selected.start_time)} – ${formatTime(selected.end_time)}` : 'Hotel stay'}</dd></div>
              <div><dt className="text-xs font-medium uppercase text-slate-500">Reservation total</dt><dd className="mt-1 font-semibold text-slate-900">{formatAmount(selected.total_price, selected.currency)}</dd><dd className="text-sm text-slate-600">{selected.number_of_guests} guest{selected.number_of_guests === 1 ? '' : 's'} · {selected.rooms_reserved} room{selected.rooms_reserved === 1 ? '' : 's'}</dd></div>
              {selected.barber_offering_name && <div><dt className="text-xs font-medium uppercase text-slate-500">Barber service</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{selected.barber_offering_name} · {selected.barber_staff_name}</dd></div>}
              {selected.hotel_room_type_name && <div><dt className="text-xs font-medium uppercase text-slate-500">Room type</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{selected.hotel_room_type_name}</dd></div>}
              {selected.event_type && <div><dt className="text-xs font-medium uppercase text-slate-500">Event</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{selected.event_type}</dd></div>}
            </dl>
            {actionButtons(selected).length > 0 && (
              <div className="mt-5 flex flex-wrap justify-end gap-2">
                {actionButtons(selected).map(({ action, label, tone }) => <button className={`rounded-xl px-3.5 py-2.5 text-sm font-semibold ${tone}`} key={action} onClick={() => setConfirming({ booking: selected, action })} type="button">{label}</button>)}
              </div>
            )}
          </section>
        </div>
      )}
      {confirming && (
        <ConfirmDialog
          busy={busy}
          confirmLabel={actionLabels[confirming.action]}
          message={`This will update reservation ${String(confirming.booking.reference).slice(0, 13)}… from ${confirming.booking.status.toLowerCase()} to ${confirming.action === 'confirm' ? 'confirmed' : confirming.action === 'complete' ? 'completed' : confirming.action === 'reject' ? 'rejected' : 'cancelled'}.`}
          onCancel={() => setConfirming(null)}
          onConfirm={runAction}
          title={`${actionLabels[confirming.action]}?`}
          tone={['cancel', 'reject'].includes(confirming.action) ? 'rose' : 'indigo'}
        />
      )}
    </div>
  );
}
