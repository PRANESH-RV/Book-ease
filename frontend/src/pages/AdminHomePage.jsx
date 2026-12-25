import {
  Activity,
  ArrowUpRight,
  Building2,
  CalendarDays,
  ChevronDown,
  Layers3,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getAdminOverview } from '../services/admin';
import { getApiErrorMessage } from '../utils/apiErrors';
import BookingsPanel from '../components/admin/BookingsPanel';
import CategoriesPanel from '../components/admin/CategoriesPanel';
import { ErrorBlock, LoadingBlock, Toast } from '../components/admin/AdminPrimitives';
import OverviewPanel from '../components/admin/OverviewPanel';
import ServicesPanel from '../components/admin/ServicesPanel';
import UsersPanel from '../components/admin/UsersPanel';

const sections = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'bookings', label: 'Bookings', icon: CalendarDays },
  { id: 'services', label: 'Services', icon: Building2 },
  { id: 'categories', label: 'Categories', icon: Layers3 },
  { id: 'customers', label: 'Customers', icon: Users },
];

const titles = {
  overview: ['Dashboard overview', 'Monitor reservations, customers, and service performance.'],
  bookings: ['Booking management', 'Review and manage reservations across every service category.'],
  services: ['Service management', 'Keep every listing accurate, bookable, and up to date.'],
  categories: ['Category management', 'Organize supported service types and their catalog descriptions.'],
  customers: ['Customer management', 'Review customer records and account access.'],
};

export default function AdminHomePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');
  const [overviewRevision, setOverviewRevision] = useState(0);
  const [bookingSearch, setBookingSearch] = useState('');
  const [signOutError, setSignOutError] = useState('');

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError('');
    try {
      setOverview(await getAdminOverview());
    } catch (requestError) {
      setOverviewError(getApiErrorMessage(requestError, 'The dashboard summary could not be loaded.'));
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  useEffect(() => { loadOverview(); }, [loadOverview, overviewRevision]);
  useEffect(() => {
    if (!toast) return undefined;
    const timeout = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  function viewCustomerBookings(email) {
    setBookingSearch(email);
    setActiveSection('bookings');
    setMobileNavOpen(false);
  }

  async function handleSignOut() {
    setSignOutError('');
    try {
      await signOut();
      navigate('/login', { replace: true });
    } catch (requestError) {
      setSignOutError(getApiErrorMessage(requestError, 'Unable to sign out. Please try again.'));
    }
  }

  function navigateSection(section) {
    setActiveSection(section);
    setMobileNavOpen(false);
    setBookingSearch('');
  }

  const [pageTitle, pageSubtitle] = titles[activeSection];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[260px] flex-col border-r border-slate-200 bg-white lg:flex">
        <Link className="flex h-[76px] items-center gap-3 border-b border-slate-100 px-6" to="/">
          <span className="flex size-10 items-center justify-center rounded-xl bg-indigo-700 text-white shadow-sm"><CalendarDays size={20} /></span>
          <span><span className="block text-lg font-bold tracking-tight text-slate-950">BookEase</span><span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400">Admin workspace</span></span>
        </Link>
        <div className="px-4 pt-7">
          <p className="px-3 text-[10px] font-bold uppercase tracking-[0.19em] text-slate-400">Manage platform</p>
          <nav aria-label="Administrator navigation" className="mt-3 space-y-1">
            {sections.map(({ id, label, icon: Icon }) => (
              <button
                aria-current={activeSection === id ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${activeSection === id ? 'bg-indigo-50 text-indigo-800' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'}`}
                key={id}
                onClick={() => navigateSection(id)}
                type="button"
              >
                <Icon aria-hidden="true" size={18} />
                {label}
                {activeSection === id && <span className="ml-auto size-1.5 rounded-full bg-indigo-600" />}
              </button>
            ))}
          </nav>
        </div>
        <div className="mt-auto p-4">
          <div className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-sky-50 p-4">
            <div className="flex items-center gap-2 text-indigo-800"><ShieldCheck size={17} /><span className="text-xs font-bold uppercase tracking-wide">Protected workspace</span></div>
            <p className="mt-2 text-xs leading-5 text-slate-600">Administrator changes are permission-checked and recorded for review.</p>
          </div>
        </div>
      </aside>

      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex h-[76px] items-center justify-between gap-4 px-4 sm:px-7">
            <div className="flex min-w-0 items-center gap-3">
              <button aria-label="Toggle admin navigation" className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMobileNavOpen((open) => !open)} type="button">
                {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">BookEase / Admin</p>
                <h1 className="truncate text-base font-semibold text-slate-950 sm:text-lg">{pageTitle}</h1>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-4">
              <Link className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-indigo-700 sm:inline-flex" to="/">
                View site <ArrowUpRight size={15} />
              </Link>
              <span className="hidden h-8 w-px bg-slate-200 sm:block" />
              <div className="hidden text-right md:block">
                <p className="text-sm font-semibold text-slate-900">{user?.full_name}</p>
                <p className="text-xs text-slate-500">Administrator</p>
              </div>
              <div className="group relative">
                <button className="flex items-center gap-2 rounded-xl border border-slate-200 p-1.5 pr-2.5 transition hover:bg-slate-50" type="button">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-100 text-xs font-bold text-indigo-800">{user?.full_name?.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
                  <ChevronDown className="text-slate-400" size={15} />
                </button>
                <div className="invisible absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-2 opacity-0 shadow-lg transition group-focus-within:visible group-focus-within:opacity-100">
                  <div className="border-b border-slate-100 px-3 py-2 md:hidden"><p className="text-sm font-semibold">{user?.full_name}</p><p className="text-xs text-slate-500">Administrator</p></div>
                  <Link className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50 sm:hidden" to="/"><ArrowUpRight size={15} /> View public site</Link>
                  <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-rose-700 hover:bg-rose-50" onClick={handleSignOut} type="button"><LogOut size={15} /> Sign out</button>
                </div>
              </div>
            </div>
          </div>
          {mobileNavOpen && (
            <nav aria-label="Mobile administrator navigation" className="border-t border-slate-100 bg-white p-3 lg:hidden">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {sections.map(({ id, label, icon: Icon }) => (
                  <button className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold ${activeSection === id ? 'bg-indigo-50 text-indigo-800' : 'text-slate-600 hover:bg-slate-50'}`} key={id} onClick={() => navigateSection(id)} type="button"><Icon size={16} />{label}</button>
                ))}
              </div>
            </nav>
          )}
        </header>

        <main className="mx-auto max-w-[1600px] px-4 py-6 sm:px-7 sm:py-8">
          {signOutError && <div className="mb-5"><ErrorBlock message={signOutError} /></div>}
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-sm text-slate-500">{pageSubtitle}</p></div>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800"><span className="size-1.5 rounded-full bg-emerald-500" />Live data</p>
          </div>
          {activeSection === 'overview' && (
            overviewLoading && !overview
              ? <LoadingBlock label="Gathering your dashboard overview…" />
              : <OverviewPanel data={overview} error={overviewError} isLoading={overviewLoading} onRetry={loadOverview} onViewBookings={() => navigateSection('bookings')} />
          )}
          {activeSection === 'bookings' && <BookingsPanel initialSearch={bookingSearch} onChanged={() => setOverviewRevision((value) => value + 1)} onNotify={setToast} />}
          {activeSection === 'services' && <ServicesPanel onChanged={() => setOverviewRevision((value) => value + 1)} onNotify={setToast} />}
          {activeSection === 'categories' && <CategoriesPanel onChanged={() => setOverviewRevision((value) => value + 1)} onNotify={setToast} />}
          {activeSection === 'customers' && <UsersPanel onNotify={setToast} onViewBookings={viewCustomerBookings} />}
          {overviewLoading && overview && <p className="mt-5 text-right text-xs text-slate-400" role="status">Refreshing dashboard metrics…</p>}
        </main>
      </div>
      {toast && <Toast onClose={() => setToast(null)} toast={toast} />}
    </div>
  );
}
