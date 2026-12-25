import { Link, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import SiteLayout from './layouts/SiteLayout';
import AdminHomePage from './pages/AdminHomePage';
import BookingHistoryPage from './pages/BookingHistoryPage';
import CustomerDashboardPage from './pages/CustomerDashboardPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import ProfilePage from './pages/ProfilePage';
import RegistrationPage from './pages/RegistrationPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import ServiceCatalogPage from './pages/ServiceCatalogPage';
import ServiceDetailPage from './pages/ServiceDetailPage';

function NotFoundPage() {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <p className="text-sm font-bold uppercase tracking-[0.18em] text-indigo-700">404</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950">This page took a different turn.</h1>
      <Link className="mt-5 rounded-xl bg-indigo-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800" to="/">Back to BookEase</Link>
    </main>
  );
}

function AccessDeniedPage() {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-950">Access denied</h1>
      <p className="mt-3 text-slate-600">Your account does not have permission to view this page.</p>
      <Link className="mt-5 font-semibold text-indigo-700 hover:text-indigo-800" to="/">Return home</Link>
    </main>
  );
}

function Branded({ children }) {
  return <SiteLayout>{children}</SiteLayout>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Branded><HomePage /></Branded>} path="/" />
      <Route element={<Branded><ServiceCatalogPage /></Branded>} path="/services" />
      <Route element={<Branded><ServiceCatalogPage category="barber_shop" /></Branded>} path="/barber-shops" />
      <Route element={<Branded><ServiceCatalogPage category="hotel" /></Branded>} path="/hotels" />
      <Route element={<Branded><ServiceCatalogPage category="function_hall" /></Branded>} path="/function-halls" />
      <Route element={<Branded><ServiceDetailPage /></Branded>} path="/services/:serviceId" />
      <Route element={<LoginPage />} path="/login" />
      <Route element={<RegistrationPage />} path="/register" />
      <Route element={<ForgotPasswordPage />} path="/forgot-password" />
      <Route element={<ResetPasswordPage />} path="/reset-password" />
      <Route
        element={(
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <Branded><CustomerDashboardPage /></Branded>
          </ProtectedRoute>
        )}
        path="/dashboard"
      />
      <Route
        element={(
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <Branded><BookingHistoryPage /></Branded>
          </ProtectedRoute>
        )}
        path="/bookings"
      />
      <Route
        element={(
          <ProtectedRoute allowedRoles={['CUSTOMER']}>
            <Branded><ProfilePage /></Branded>
          </ProtectedRoute>
        )}
        path="/profile"
      />
      <Route
        element={(
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminHomePage />
          </ProtectedRoute>
        )}
        path="/admin"
      />
      <Route element={<Branded><AccessDeniedPage /></Branded>} path="/access-denied" />
      <Route element={<Branded><NotFoundPage /></Branded>} path="*" />
    </Routes>
  );
}
