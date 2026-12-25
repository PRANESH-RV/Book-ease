import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import FormField from '../components/FormField';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../utils/apiErrors';

export default function RegistrationPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone_number: '',
    password: '',
    confirm_password: '',
  });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirm_password) {
      setError('The passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await register({
        full_name: form.full_name,
        email: form.email,
        phone_number: form.phone_number,
        password: form.password,
      });
      navigate('/profile', { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to create your account. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      description="Create a secure account to manage your bookings."
      title="Create your account"
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        {error && (
          <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
            {error}
          </p>
        )}
        <FormField
          autoComplete="name"
          id="full_name"
          label="Full name"
          onChange={updateField}
          required
          value={form.full_name}
        />
        <FormField
          autoComplete="email"
          id="email"
          label="Email address"
          onChange={updateField}
          required
          type="email"
          value={form.email}
        />
        <FormField
          autoComplete="tel"
          id="phone_number"
          label="Phone number"
          onChange={updateField}
          pattern="^\+?[0-9][0-9\s().-]{5,30}$"
          placeholder="+1 555 123 4567"
          required
          type="tel"
          value={form.phone_number}
        />
        <FormField
          autoComplete="new-password"
          id="password"
          label="Password"
          onChange={updateField}
          required
          type="password"
          value={form.password}
        />
        <p className="-mt-2 text-xs text-slate-500">
          Use at least 8 characters. Common, numeric-only, or personal-information passwords are rejected.
        </p>
        <FormField
          autoComplete="new-password"
          id="confirm_password"
          label="Confirm password"
          onChange={updateField}
          required
          type="password"
          value={form.confirm_password}
        />
        <button
          className="w-full rounded-xl bg-indigo-700 px-4 py-3 font-semibold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Already registered?{' '}
        <Link className="font-semibold text-indigo-700 hover:text-indigo-800" to="/login">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
