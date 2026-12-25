import { useEffect, useState } from 'react';
import { LockKeyhole, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import FormField from '../components/FormField';
import PageIntro from '../components/PageIntro';
import { useAuth } from '../context/AuthContext';
import { getApiErrorMessage } from '../utils/apiErrors';

export default function ProfilePage() {
  const { user, saveProfile, updatePassword, signOut } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState({
    full_name: user.full_name,
    phone_number: user.phone_number || '',
  });
  const [passwords, setPasswords] = useState({ old_password: '', new_password: '' });
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  useEffect(() => {
    setProfile({
      full_name: user.full_name,
      phone_number: user.phone_number || '',
    });
  }, [user.full_name, user.phone_number]);

  async function saveProfileDetails(event) {
    event.preventDefault();
    setProfileError('');
    setProfileMessage('');
    setIsSavingProfile(true);
    try {
      await saveProfile(profile);
      setProfileMessage('Your profile has been updated.');
    } catch (error) {
      setProfileError(getApiErrorMessage(error, 'Unable to update your profile.'));
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function changeAccountPassword(event) {
    event.preventDefault();
    setPasswordError('');
    setIsChangingPassword(true);
    try {
      await updatePassword(passwords);
      navigate('/login?passwordChanged=1', { replace: true });
    } catch (error) {
      setPasswordError(getApiErrorMessage(error, 'Unable to change your password.'));
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function handleSignOut() {
    setPasswordError('');
    try {
      await signOut();
      navigate('/login', { replace: true });
    } catch (error) {
      setPasswordError(getApiErrorMessage(error, 'Unable to sign out. Please try again.'));
    }
  }

  return (
    <main className="mx-auto min-h-[60vh] max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
      <PageIntro description={`Manage your BookEase account, ${user.email}.`} eyebrow="Account settings" title="Your profile" />
      <div className="grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
        <aside className="rounded-2xl bg-slate-950 p-6 text-white sm:p-8">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-white/10"><UserRound aria-hidden="true" size={22} /></span>
          <h2 className="mt-5 text-xl font-semibold">{user.full_name}</h2>
          <p className="mt-1 text-sm text-slate-300">{user.email}</p>
          <p className="mt-6 border-t border-white/15 pt-5 text-sm leading-6 text-slate-300">Your account details are used to help manage booking requests and keep you updated.</p>
          <button className="mt-5 text-sm font-semibold text-rose-300 transition hover:text-rose-200" onClick={handleSignOut} type="button">Sign out</button>
        </aside>

        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-lg font-semibold text-slate-950">Personal details</h2>
            <p className="mt-1 text-sm text-slate-500">Update the contact information associated with your account.</p>
            <form className="mt-6 space-y-4" onSubmit={saveProfileDetails}>
              {profileMessage && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{profileMessage}</p>}
              {profileError && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{profileError}</p>}
              <FormField autoComplete="name" id="full_name" label="Full name" onChange={(event) => setProfile({ ...profile, full_name: event.target.value })} required value={profile.full_name} />
              <FormField autoComplete="email" id="email" label="Email address" readOnly value={user.email} />
              <FormField autoComplete="tel" id="phone_number" label="Phone number" onChange={(event) => setProfile({ ...profile, phone_number: event.target.value })} pattern="^\+?[0-9][0-9\s().-]{5,30}$" required type="tel" value={profile.phone_number} />
              <button className="rounded-xl bg-indigo-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800 disabled:opacity-60" disabled={isSavingProfile} type="submit">{isSavingProfile ? 'Saving…' : 'Save changes'}</button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <span className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><LockKeyhole aria-hidden="true" size={18} /></span>
            <h2 className="mt-4 text-lg font-semibold text-slate-950">Password and security</h2>
            <p className="mt-1 text-sm text-slate-500">Changing your password signs you out of this session.</p>
            <form className="mt-5 space-y-4" onSubmit={changeAccountPassword}>
              {passwordError && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{passwordError}</p>}
              <FormField autoComplete="current-password" id="old_password" label="Current password" onChange={(event) => setPasswords({ ...passwords, old_password: event.target.value })} required type="password" value={passwords.old_password} />
              <FormField autoComplete="new-password" id="new_password" label="New password" onChange={(event) => setPasswords({ ...passwords, new_password: event.target.value })} required type="password" value={passwords.new_password} />
              <button className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60" disabled={isChangingPassword} type="submit">{isChangingPassword ? 'Updating…' : 'Update password'}</button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
