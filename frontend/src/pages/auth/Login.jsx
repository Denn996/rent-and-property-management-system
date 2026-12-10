import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound } from 'lucide-react';
import AuthLayout from '../../components/common/AuthLayout';
import { useAuth } from '../../context/useAuth';
import { isManagementUser } from '../../utils/authRoles';

export default function Login() {
  const location = useLocation();
  const [username, setUsername] = useState(location.state?.username || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login, reauthNotice, clearReauthNotice } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    clearReauthNotice();
    setLoading(true);

    try {
      const loggedUser = await login(username.trim(), password);
      navigate(isManagementUser(loggedUser) ? '/landlord' : '/tenant');
    } catch (err) {
      if (!err.response) {
        setError('Cannot connect to the Django server. Ensure python3 manage.py runserver is running and CORS is enabled.');
      } else if (err.response.status === 404) {
        setError('Login API endpoint (/api/v1/auth/login/) was not found on the server.');
      } else {
        setError(err.response?.data?.detail || 'Invalid username or password.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <p className="text-sm font-semibold text-[#34d399]">WELCOME BACK</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#e6edf7]">Sign in to your account</h2>
          <p className="mt-2 text-sm leading-6 text-[#9fb0c9]">Enter your details to continue to your rent portal.</p>
        </div>

        {location.state?.registrationSuccess && (
          <div role="status" className="flex items-start gap-2.5 rounded-xl border border-[#1f5954] bg-[#0f332c] p-3.5 text-sm text-[#6ee7b7]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{location.state.registrationSuccess}</p>
          </div>
        )}

        {!error && reauthNotice && (
          <div role="status" className="flex items-start gap-2.5 rounded-xl border border-[#5c461f] bg-[#332711] p-3.5 text-sm text-[#fcd34d]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{reauthNotice}</p>
          </div>
        )}

        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[#6e2d35] bg-[#38181c] p-3.5 text-sm text-[#fca5a5]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label htmlFor="username" className="mb-1.5 block text-sm font-medium text-[#cbd5e1]">Username</label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              required
              placeholder="Your username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-3 text-sm text-[#e6edf7] shadow-sm transition placeholder:text-[#788ba8] hover:border-[#3b598a] focus:border-[#34d399] focus:bg-[#122038] focus:outline-none focus:ring-4 focus:ring-[#34d399]/15"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-[#cbd5e1]">Password</label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#788ba8]" aria-hidden="true" />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#2c446e] bg-[#182946] py-3 pr-12 pl-10 text-sm text-[#e6edf7] shadow-sm transition placeholder:text-[#788ba8] hover:border-[#3b598a] focus:border-[#34d399] focus:bg-[#122038] focus:outline-none focus:ring-4 focus:ring-[#34d399]/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#8ca0bd] transition hover:text-[#e6edf7]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword
                  ? <EyeOff className="h-4 w-4" aria-hidden="true" />
                  : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-emerald flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold focus:outline-none focus:ring-4 focus:ring-emerald-500/25 disabled:cursor-wait disabled:opacity-70"
        >
          {loading ? 'Signing in…' : 'Sign in'}
          {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
        </button>

        <p className="text-center text-sm text-[#9fb0c9]">
          New tenant?{' '}
          <Link to="/register" className="font-semibold text-[#34d399] hover:underline">
            Create an account
          </Link>
        </p>
        <p className="text-center text-xs text-[#788ba8]">Your account is protected with secure authentication.</p>
      </form>
    </AuthLayout>
  );
}
