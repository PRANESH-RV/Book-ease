import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import api, { setAccessToken } from '../services/api';
import * as authService from '../services/auth';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [initializationError, setInitializationError] = useState('');

  useEffect(() => {
    let mounted = true;
    const handleExpired = () => {
      setAccessToken(null);
      if (mounted) {
        setUser(null);
      }
    };
    window.addEventListener('bookease:auth-expired', handleExpired);

    async function restoreSession() {
      try {
        const refreshed = await authService.refreshSession();
        setAccessToken(refreshed.access);
        const profile = await authService.getProfile();
        if (mounted) {
          setUser(profile);
        }
      } catch (error) {
        setAccessToken(null);
        if (error.response?.status && [400, 401].includes(error.response.status)) {
          if (mounted) {
            setUser(null);
          }
        } else if (mounted) {
          setInitializationError('Unable to connect to BookEase. Please try again.');
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    restoreSession();
    return () => {
      mounted = false;
      window.removeEventListener('bookease:auth-expired', handleExpired);
    };
  }, []);

  const signIn = useCallback(async (credentials) => {
    setInitializationError('');
    const session = await authService.login(credentials);
    setAccessToken(session.access);
    setUser(session.user);
    return session.user;
  }, []);

  const register = useCallback(async (details) => {
    setInitializationError('');
    const session = await authService.registerCustomer(details);
    setAccessToken(session.access);
    setUser(session.user);
    return session.user;
  }, []);

  const signOut = useCallback(async () => {
    await authService.logout();
    setAccessToken(null);
    setUser(null);
  }, []);

  const saveProfile = useCallback(async (details) => {
    const updatedUser = await authService.updateProfile(details);
    setUser(updatedUser);
    return updatedUser;
  }, []);

  const updatePassword = useCallback(async (details) => {
    const result = await authService.changePassword(details);
    setAccessToken(null);
    setUser(null);
    return result;
  }, []);

  const value = useMemo(() => ({
    user,
    isLoading,
    initializationError,
    signIn,
    register,
    signOut,
    saveProfile,
    updatePassword,
  }), [
    user,
    isLoading,
    initializationError,
    signIn,
    register,
    signOut,
    saveProfile,
    updatePassword,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
