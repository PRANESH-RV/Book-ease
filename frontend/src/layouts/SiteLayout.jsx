import SiteFooter from '../components/SiteFooter';
import SiteHeader from '../components/SiteHeader';

export default function SiteLayout({ children }) {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}
