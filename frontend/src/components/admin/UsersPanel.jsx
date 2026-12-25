import { Ban, CheckCircle2, History, Search, UserRound } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { getAdminUsers, updateAdminUserStatus } from '../../services/admin';
import { getApiErrorMessage } from '../../utils/apiErrors';
import {
  ConfirmDialog,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PaginationBar,
  StatusBadge,
} from './AdminPrimitives';

function joinedDate(value) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value));
}

export default function UsersPanel({ onNotify, onViewBookings }) {
  const [users, setUsers] = useState([]);
  const [count, setCount] = useState(0);
  const [filters, setFilters] = useState({ search: '', account_status: '' });
  const [appliedFilters, setAppliedFilters] = useState({});
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const limit = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const page = await getAdminUsers({ ...appliedFilters, limit, offset });
      setUsers(page.results || []);
      setCount(page.count || 0);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Customer accounts could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [appliedFilters, offset]);

  useEffect(() => { load(); }, [load]);

  function applyFilters(event) {
    event.preventDefault();
    setOffset(0);
    setAppliedFilters({ ...filters });
  }

  async function toggleStatus() {
    if (!confirming) return;
    setBusy(true);
    try {
      await updateAdminUserStatus(confirming.id, confirming.active);
      setConfirming(null);
      await load();
      onNotify({
        type: 'success',
        message: confirming.active ? 'Customer account activated.' : 'Customer account deactivated.',
      });
    } catch (requestError) {
      setConfirming(null);
      onNotify({ type: 'error', message: getApiErrorMessage(requestError, 'The account status could not be updated.') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-slate-950">Customers</h2>
        <p className="mt-1 text-sm text-slate-500">Review registered customers and manage account access.</p>
      </div>
      <form className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[1fr_220px_auto]" onSubmit={applyFilters}>
        <label className="relative block">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
          <input className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100" onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Search name, email, or phone" value={filters.search} />
        </label>
        <select aria-label="Filter by account status" className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-700" onChange={(event) => setFilters((current) => ({ ...current, account_status: event.target.value }))} value={filters.account_status}>
          <option value="">All account statuses</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="CLOSED">Closed</option>
        </select>
        <button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50" type="submit">Apply filters</button>
      </form>
      {error && <ErrorBlock message={error} onRetry={load} />}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4"><p className="text-sm font-semibold text-slate-900">{count.toLocaleString()} customer accounts</p></div>
        {loading ? <LoadingBlock label="Loading customer accounts…" /> : users.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-3 font-semibold">Customer</th><th className="px-5 py-3 font-semibold">Phone</th><th className="px-5 py-3 font-semibold">Bookings</th><th className="px-5 py-3 font-semibold">Joined</th><th className="px-5 py-3 font-semibold">Status</th><th className="px-5 py-3 text-right font-semibold">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((user) => (
                  <tr className="hover:bg-slate-50/70" key={user.id}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-full bg-indigo-50 text-indigo-700"><UserRound size={18} /></span><div><p className="font-semibold text-slate-900">{user.full_name}</p><p className="mt-0.5 text-xs text-slate-500">{user.email}</p></div></div>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{user.phone_number || '—'}</td>
                    <td className="px-5 py-3.5 font-semibold text-slate-800">{user.booking_count}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-slate-600">{joinedDate(user.created_at)}</td>
                    <td className="px-5 py-3.5"><StatusBadge status={user.account_status} /></td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-2">
                        <button className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50" onClick={() => onViewBookings(user.email)} type="button"><History size={14} />History</button>
                        {user.account_status === 'ACTIVE' ? (
                          <button className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50" onClick={() => setConfirming({ ...user, active: false })} type="button"><Ban size={14} />Deactivate</button>
                        ) : (
                          <button className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50" onClick={() => setConfirming({ ...user, active: true })} type="button"><CheckCircle2 size={14} />Activate</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <PaginationBar count={count} limit={limit} offset={offset} onChange={setOffset} />
          </div>
        ) : (
          <div className="p-5"><EmptyBlock message="Try another search or check back when customers register." title="No customer accounts found" /></div>
        )}
      </section>
      {confirming && (
        <ConfirmDialog
          busy={busy}
          confirmLabel={confirming.active ? 'Activate account' : 'Deactivate account'}
          message={confirming.active
            ? `Restore access for ${confirming.full_name}?`
            : `Suspend ${confirming.full_name}'s account? The customer will no longer be able to make reservations.`}
          onCancel={() => setConfirming(null)}
          onConfirm={toggleStatus}
          title={confirming.active ? 'Activate this customer?' : 'Deactivate this customer?'}
          tone={confirming.active ? 'indigo' : 'rose'}
        />
      )}
    </div>
  );
}
