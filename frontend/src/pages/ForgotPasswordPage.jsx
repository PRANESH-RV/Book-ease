import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout';
import FormField from '../components/FormField';
import { requestPasswordReset } from '../services/auth';
import { getApiErrorMessage } from '../utils/apiErrors';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const response = await requestPasswordReset(email);
      setMessage(response.detail);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to request a password reset right now.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      description="Enter your account email. If it is registered, we’ll send password reset instructions."
      title="Reset your password"
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        {error && (
          <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
            {message}
          </p>
        )}
        <FormField
          autoComplete="email"
          id="email"
          label="Email address"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
        <button
          className="w-full rounded-xl bg-indigo-700 px-4 py-3 font-semibold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? 'Sending…' : 'Send reset instructions'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm">
        <Link className="font-semibold text-indigo-700 hover:text-indigo-800" to="/login">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
