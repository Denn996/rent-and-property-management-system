import { useCallback, useEffect, useState } from 'react';
import axiosClient, { clearStoredAuth } from '../api/axiosClient';
import { AuthContext } from './authContext';

function isBackForwardNavigation() {
  try {
    const [navEntry] = performance.getEntriesByType('navigation');
    return navEntry?.type === 'back_forward';
  } catch {
    return false;
  }
}

function hasStoredSession() {
  return Boolean(
    localStorage.getItem('access_token') ||
      localStorage.getItem('refresh_token') ||
      localStorage.getItem('user')
  );
}

const BACK_NAV_NOTICE =
  'You were signed out after navigating back. Please sign in again to continue.';

export function AuthProvider({ children }) {
  const [initialState] = useState(() => {
    const hadSession = hasStoredSession();
    if (isBackForwardNavigation() && hadSession) {
      clearStoredAuth();
      return { user: null, notice: BACK_NAV_NOTICE };
    }

    const saved = localStorage.getItem('user');
    if (!saved) return { user: null, notice: '' };
    try {
      return { user: JSON.parse(saved), notice: '' };
    } catch {
      clearStoredAuth();
      return { user: null, notice: '' };
    }
  });

  const [user, setUser] = useState(initialState.user);
  const [reauthNotice, setReauthNotice] = useState(initialState.notice);

  const clearReauthNotice = useCallback(() => {
    setReauthNotice('');
  }, []);

  const login = async (username, password) => {
    const res = await axiosClient.post('/auth/login/', { username, password });
    localStorage.setItem('access_token', res.data.access);
    localStorage.setItem('refresh_token', res.data.refresh);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    setReauthNotice('');
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = useCallback(() => {
    clearStoredAuth();
    setReauthNotice('');
    setUser(null);
  }, []);

  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
    };

    const handleBackOrForward = () => {
      const hadSession = hasStoredSession();
      clearStoredAuth();
      setUser(null);
      if (hadSession) {
        setReauthNotice(BACK_NAV_NOTICE);
      }
    };

    const handlePageShow = (event) => {
      if (event.persisted) {
        handleBackOrForward();
      }
    };

    window.addEventListener('auth:expired', handleExpired);
    window.addEventListener('popstate', handleBackOrForward);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('auth:expired', handleExpired);
      window.removeEventListener('popstate', handleBackOrForward);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, reauthNotice, clearReauthNotice }}>
      {children}
    </AuthContext.Provider>
  );
}
