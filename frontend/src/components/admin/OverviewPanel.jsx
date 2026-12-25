import {
  Activity,
  CalendarCheck2,
  CalendarClock,
  CircleCheck,
  CircleX,
  DoorOpen,
  Hotel,
  Scissors,
  Users,
  Wallet,
} from 'lucide-react';
import { EmptyBlock, ErrorBlock, LoadingBlock, StatCard, StatusBadge } from './AdminPrimitives';

function currencyFormat(value, currency) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(Number(value) || 0);
  } catch {
    return `${Number(value).toLocaleString()} ${currency}`;
  }
}

const dateLabel = (value) => new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
}).format(new Date(value));

export default function OverviewPanel({ data, error, isLoading, onRetry, onViewBookings }) {
  if (isLoading && !data) return <LoadingBlock label="Gathering your dashboard overview…" />;
  if (error && !data) return <ErrorBlock message={error} onRetry={onRetry} />;
  if (!data) return null;

  const bookingStats = data.bookings_by_status || {};
  const categoryStats = data.bookings_by_category || {};
  const chart = data.monthly_bookings || [];
  const maxMonthly = Math.max(1, ...chart.map((item) => item.count));
  const totalBookings = Object.values(categoryStats).reduce((total, value) => total + value, 0);
  const revenue = data.revenue_by_currency || [];

  return (
    <div className="space-y-6">
      {error && <ErrorBlock message={error} onRetry={onRetry} />}
      <section className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-5">
        <StatCard detail="Customer accounts" icon={Users} label="Registered users" tone="sky" value={data.total_users.toLocaleString()} />
        <StatCard detail="All listing statuses" icon={DoorOpen} label="Services" tone="violet" value={data.total_services.toLocaleString()} />
        <StatCard detail="Barber appointments" icon={Scissors} label="Barber bookings" tone="indigo" value={categoryStats.barber_shop || 0} />
        <StatCard detail="Hotel reservations" icon={Hotel} label="Hotel bookings" tone="emerald" value={categoryStats.hotel || 0} />
        <StatCard detail="Hall reservations" icon={CalendarCheck2} label="Function hall bookings" tone="amber" value={categoryStats.function_hall || 0} />
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={CalendarClock} label="Pending" tone="amber" value={bookingStats.pending || 0} />
        <StatCard icon={CircleCheck} label="Confirmed" tone="emerald" value={bookingStats.confirmed || 0} />
        <StatCard icon={CircleX} label="Cancelled" tone="rose" value={bookingStats.cancelled || 0} />
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-500">Recorded revenue</p>
              {revenue.length ? (
                <div className="mt-2 space-y-1">
                  {revenue.map((item) => (
                    <p className="text-xl font-bold tracking-tight text-slate-950" key={item.currency}>
                      {currencyFormat(item.total, item.currency)}
                      <span className="ml-2 text-xs font-medium text-slate-500">{item.currency}</span>
                    </p>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xl font-bold tracking-tight text-slate-950">—</p>
              )}
              <p className="mt-1 text-xs text-slate-500">{revenue.length ? 'Successful payment records only' : 'No successful payments recorded'}</p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Wallet aria-hidden="true" size={19} />
            </span>
          </div>
        </article>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Activity className="text-indigo-600" size={18} />
                <h2 className="font-semibold text-slate-950">Booking activity</h2>
              </div>
              <p className="mt-1 text-sm text-slate-500">Reservations created over the last six months</p>
            </div>
            <button className="text-sm font-semibold text-indigo-700 hover:text-indigo-900" onClick={() => onViewBookings({})} type="button">
              View bookings
            </button>
          </div>
          <div aria-label="Bookings per month" className="mt-8 flex h-52 items-end gap-3 border-b border-slate-100 px-1" role="img">
            {chart.map((item) => {
              const height = item.count ? Math.max(10, Math.round((item.count / maxMonthly) * 100)) : 3;
              return (
                <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2" key={item.month}>
                  <span className="text-xs font-semibold text-slate-600">{item.count || ''}</span>
                  <div
                    className={`w-full max-w-12 rounded-t-lg transition-all ${item.count ? 'bg-indigo-500 hover:bg-indigo-600' : 'bg-slate-100'}`}
                    style={{ height: `${height}%` }}
                    title={`${item.label}: ${item.count} bookings`}
                  />
                  <span className="pb-2 text-xs text-slate-500">{item.label}</span>
                </div>
              );
            })}
          </div>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="font-semibold text-slate-950">Bookings by category</h2>
          <p className="mt-1 text-sm text-slate-500">{totalBookings.toLocaleString()} reservations in total</p>
          <div className="mt-7 space-y-5">
            {[
              { key: 'barber_shop', label: 'Barber shops', icon: Scissors, tone: 'bg-indigo-500' },
              { key: 'hotel', label: 'Hotels', icon: Hotel, tone: 'bg-emerald-500' },
              { key: 'function_hall', label: 'Function halls', icon: CalendarCheck2, tone: 'bg-amber-500' },
            ].map(({ key, label, icon: Icon, tone }) => {
              const count = categoryStats[key] || 0;
              const width = totalBookings ? Math.max(4, (count / totalBookings) * 100) : 0;
              return (
                <div key={key}>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="flex items-center gap-2 font-medium text-slate-700"><Icon className="text-slate-400" size={15} />{label}</span>
                    <span className="font-semibold text-slate-950">{count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${tone}`} style={{ width: `${width}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-3 px-5 py-5 sm:px-6">
            <div>
              <h2 className="font-semibold text-slate-950">Recent bookings</h2>
              <p className="mt-1 text-sm text-slate-500">Latest reservations across all categories</p>
            </div>
            <button className="text-sm font-semibold text-indigo-700 hover:text-indigo-900" onClick={() => onViewBookings({})} type="button">View all</button>
          </div>
          {data.recent_bookings?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr><th className="px-5 py-3 font-semibold">Customer</th><th className="px-5 py-3 font-semibold">Service</th><th className="px-5 py-3 font-semibold">Date</th><th className="px-5 py-3 font-semibold">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recent_bookings.map((booking) => (
                    <tr className="hover:bg-slate-50/70" key={booking.id}>
                      <td className="px-5 py-3.5"><p className="font-medium text-slate-900">{booking.customer.full_name}</p><p className="mt-0.5 text-xs text-slate-500">{booking.customer.email}</p></td>
                      <td className="px-5 py-3.5"><p className="font-medium text-slate-800">{booking.service.business_name}</p><p className="mt-0.5 text-xs text-slate-500">{booking.service.category}</p></td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-slate-600">{dateLabel(booking.start_date)}</td>
                      <td className="px-5 py-3.5"><StatusBadge status={booking.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="px-5 pb-5"><EmptyBlock message="New reservations will appear here." title="No bookings yet" /></div>}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="font-semibold text-slate-950">Admin activity</h2>
          <p className="mt-1 text-sm text-slate-500">Recent changes recorded for accountability</p>
          {data.recent_actions?.length ? (
            <ul className="mt-5 space-y-4">
              {data.recent_actions.map((action) => (
                <li className="flex gap-3" key={action.id}>
                  <span className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-700">
                    <Activity aria-hidden="true" size={15} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium leading-5 text-slate-800">
                      {action.actor} <span className="font-normal text-slate-500">{action.action.replaceAll('.', ' ')}</span>
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-500">{action.details?.business_name || action.details?.reference || action.details?.email || `${action.target_type} #${action.target_id}`}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-5"><EmptyBlock message="Important administrator actions will be listed here." title="No activity recorded" /></div>
          )}
        </article>
      </section>
    </div>
  );
}
