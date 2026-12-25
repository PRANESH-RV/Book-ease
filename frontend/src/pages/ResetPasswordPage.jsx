import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import FormField from '../components/FormField';
import { confirmPasswordReset } from '../services/auth';
import { getApiErrorMessage } from '../utils/apiErrors';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const uid = searchParams.get('uid') || '';
  const token = searchParams.get('token') || '';
  const [form, setForm] = useState({ password: '', confirm_password: '' });
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!uid || !token) {
      setError('This password reset link is incomplete.');
      return;
    }
    if (form.password !== form.confirm_password) {
      setError('The passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      await confirmPasswordReset({
        uid,
        token,
        new_password: form.password,
      });
      setComplete(true);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to reset your password.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      description="Choose a new password for your BookEase account."
      title="Set a new password"
    >
      {complete ? (
        <div className="space-y-4">
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
            Your password has been reset. You can now sign in.
          </p>
          <Link className="inline-flex font-semibold text-indigo-700 hover:text-indigo-800" to="/login">
            Continue to sign in
          </Link>
        </div>
      ) : (
        <form className="space-y-5" onSubmit={handleSubmit}>
          {error && (
            <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
              {error}
            </p>
          )}
          <FormField
            autoComplete="new-password"
            id="password"
            label="New password"
            onChange={updateField}
            required
            type="password"
            value={form.password}
          />
          <FormField
            autoComplete="new-password"
            id="confirm_password"
            label="Confirm new password"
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
            {isSubmitting ? 'Saving…' : 'Reset password'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
