import { CalendarDays, ChevronDown, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getCategories } from '../services/catalog';

const defaultServiceLinks = [
  { label: 'Barber shops', to: '/barber-shops' },
  { label: 'Hotels', to: '/hotels' },
  { label: 'Function halls', to: '/function-halls' },
];
const categoryRoutes = {
  barber_shop: '/barber-shops',
  hotel: '/hotels',
  function_hall: '/function-halls',
};

const linkClass = ({ isActive }) => (
  `transition hover:text-indigo-700 ${isActive ? 'font-semibold text-indigo-700' : 'text-slate-600'}`
);

export default function SiteHeader() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [serviceLinks, setServiceLinks] = useState(defaultServiceLinks);
  const [categoryError, setCategoryError] = useState('');

  useEffect(() => {
    let mounted = true;
    getCategories()
      .then((categories) => {
        if (mounted) {
          setCategoryError('');
          setServiceLinks(categories.map((category) => ({
            label: category.name,
            to: categoryRoutes[category.code] || `/services?category=${encodeURIComponent(category.code)}`,
          })));
        }
      }, () => {
        if (mounted) {
          setCategoryError('Service categories could not be refreshed. Showing the default navigation.');
          setServiceLinks(defaultServiceLinks);
        }
      });
    return () => { mounted = false; };
  }, []);

  async function handleSignOut() {
    setSignOutError('');
    try {
      await signOut();
      setMenuOpen(false);
      navigate('/login', { replace: true });
    } catch {
      setSignOutError('Unable to sign out. Please try again.');
    }
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-5 sm:px-8">
        <Link className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-slate-950" onClick={closeMenu} to="/">
          <span className="flex size-9 items-center justify-center rounded-xl bg-indigo-700 text-white">
            <CalendarDays aria-hidden="true" size={19} />
          </span>
          BookEase
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-7 text-sm font-medium lg:flex">
          <NavLink className={linkClass} end to="/">Discover</NavLink>
          {serviceLinks.map((link) => <NavLink className={linkClass} key={link.to} to={link.to}>{link.label}</NavLink>)}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {user ? (
            <>
              <Link className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-indigo-700" to={user.role === 'ADMIN' ? '/admin' : '/dashboard'}>
                {user.role === 'ADMIN' ? 'Admin' : 'My bookings'}
              </Link>
              {user.role === 'CUSTOMER' && (
                <Link className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-indigo-700" to="/profile">
                  Account
                </Link>
              )}
              <button className="rounded-full bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-800" onClick={handleSignOut} type="button">
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link className="px-3 py-2 text-sm font-semibold text-slate-700 transition hover:text-indigo-700" to="/login">Sign in</Link>
              <Link className="rounded-full bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-800" to="/register">
                Create account
              </Link>
            </>
          )}
        </div>

        <button
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
          onClick={() => setMenuOpen((open) => !open)}
          type="button"
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {signOutError && (
        <p className="border-t border-rose-100 bg-rose-50 px-5 py-2 text-center text-sm text-rose-800" role="alert">
          {signOutError}
        </p>
      )}
      {categoryError && (
        <p className="border-t border-amber-100 bg-amber-50 px-5 py-2 text-center text-sm text-amber-800" role="status">
          {categoryError}
        </p>
      )}
      {menuOpen && (
        <nav aria-label="Mobile navigation" className="border-t border-slate-100 bg-white px-5 py-4 lg:hidden">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 text-sm font-medium">
            <NavLink className={linkClass} onClick={closeMenu} to="/">Discover</NavLink>
            {serviceLinks.map((link) => <NavLink className={`${linkClass} py-2`} key={link.to} onClick={closeMenu} to={link.to}>{link.label}</NavLink>)}
            {user ? (
              <>
                <Link className="flex items-center justify-between py-2 text-slate-600" onClick={closeMenu} to={user.role === 'ADMIN' ? '/admin' : '/dashboard'}>
                  {user.role === 'ADMIN' ? 'Admin dashboard' : 'My dashboard'} <ChevronDown aria-hidden="true" className="-rotate-90" size={15} />
                </Link>
                {user.role === 'CUSTOMER' && <Link className="py-2 text-slate-600" onClick={closeMenu} to="/profile">Profile</Link>}
                <button className="py-2 text-left font-semibold text-rose-700" onClick={handleSignOut} type="button">Sign out</button>
              </>
            ) : (
              <>
                <Link className="py-2 text-slate-600" onClick={closeMenu} to="/login">Sign in</Link>
                <Link className="py-2 font-semibold text-indigo-700" onClick={closeMenu} to="/register">Create account</Link>
              </>
            )}
          </div>
        </nav>
      )}
    </header>
  );
}
