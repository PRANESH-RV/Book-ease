import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import { useAuth } from '../context/AuthContext';
import FormField from '../components/FormField';
import { getApiErrorMessage } from '../utils/apiErrors';

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const user = await signIn(form);
      const fallback = user.role === 'ADMIN' ? '/admin' : '/profile';
      navigate(location.state?.from?.pathname || fallback, { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to sign in. Check your details and try again.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      description="Sign in to manage your BookEase account."
      title="Welcome back"
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        {searchParams.get('passwordChanged') === '1' && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
            Your password was changed. Sign in with your new password.
          </p>
        )}
        {error && (
          <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
            {error}
          </p>
        )}
        <FormField
          autoComplete="email"
          id="email"
          label="Email address"
          onChange={updateField}
          placeholder="you@example.com"
          required
          type="email"
          value={form.email}
        />
        <FormField
          autoComplete="current-password"
          id="password"
          label="Password"
          onChange={updateField}
          required
          type="password"
          value={form.password}
        />
        <div className="flex justify-end">
          <Link className="text-sm font-medium text-indigo-700 hover:text-indigo-800" to="/forgot-password">
            Forgot password?
          </Link>
        </div>
        <button
          className="w-full rounded-xl bg-indigo-700 px-4 py-3 font-semibold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        New to BookEase?{' '}
        <Link className="font-semibold text-indigo-700 hover:text-indigo-800" to="/register">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
