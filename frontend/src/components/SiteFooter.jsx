import { CalendarDays, Instagram, Linkedin, MoveUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function SiteFooter() {
  return (
    <footer className="border-t border-slate-800 bg-slate-950 text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <Link className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight" to="/">
            <span className="flex size-9 items-center justify-center rounded-xl bg-indigo-500"><CalendarDays aria-hidden="true" size={18} /></span>
            BookEase
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-6 text-slate-400">
            Thoughtful places and trusted local services, all in one easy booking experience.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-semibold">Explore</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-400">
            <li><Link className="transition hover:text-white" to="/barber-shops">Barber shops</Link></li>
            <li><Link className="transition hover:text-white" to="/hotels">Hotels</Link></li>
            <li><Link className="transition hover:text-white" to="/function-halls">Function halls</Link></li>
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold">Your account</h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-400">
            <li><Link className="transition hover:text-white" to="/login">Sign in</Link></li>
            <li><Link className="transition hover:text-white" to="/register">Create an account</Link></li>
            <li><Link className="transition hover:text-white" to="/dashboard">My bookings <MoveUpRight aria-hidden="true" className="ml-1 inline" size={13} /></Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 text-xs text-slate-500 sm:px-8">
          <p>© {new Date().getFullYear()} BookEase. Plans made easier.</p>
          <div aria-label="Social media" className="flex gap-4">
            <a aria-label="Instagram" className="transition hover:text-white" href="https://www.instagram.com/" rel="noreferrer" target="_blank"><Instagram size={17} /></a>
            <a aria-label="LinkedIn" className="transition hover:text-white" href="https://www.linkedin.com/" rel="noreferrer" target="_blank"><Linkedin size={17} /></a>
          </div>
        </div>
      </div>
    </footer>
  );
}
