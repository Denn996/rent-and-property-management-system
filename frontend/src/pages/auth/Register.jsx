import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, UserRoundPlus } from 'lucide-react';
import axiosClient from '../../api/axiosClient';
import AuthLayout from '../../components/common/AuthLayout';

const initialForm = {
  first_name: '',
  last_name: '',
  username: '',
  email: '',
  phone_number: '',
  password: '',
  confirm_password: '',
};

function normalizeKenyanPhone(value) {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('254') && /^[17]/.test(digits.slice(3))) {
    return digits;
  }
  if (digits.length === 10 && digits.startsWith('0') && /^[17]/.test(digits.slice(1))) {
    return `254${digits.slice(1)}`;
  }
  return null;
}

function getErrorMessage(error) {
  if (!error.response) return 'Cannot connect to the registration service. Please try again.';
  const data = error.response.data;
  const firstFieldError = Object.values(data || {}).find((value) => Array.isArray(value))?.[0];
  return firstFieldError || data?.detail || 'We could not create your account. Please try again.';
}

const inputClass =
  'w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-2.5 text-sm text-[#e6edf7] placeholder:text-[#788ba8] focus:border-[#34d399] focus:bg-[#122038] focus:outline-none focus:ring-4 focus:ring-[#34d399]/15';

export default function Register() {
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const updateField = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (form.password !== form.confirm_password) {
      setError('Your passwords do not match.');
      return;
    }

    const phoneNumber = normalizeKenyanPhone(form.phone_number);
    if (!phoneNumber) {
      setError('Enter a valid Kenyan mobile number, such as 0712 345 678.');
      return;
    }

    setLoading(true);
    try {
      await axiosClient.post('/auth/register/', {
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        username: form.username.trim(),
        email: form.email.trim(),
        phone_number: phoneNumber,
        password: form.password,
      });
      navigate('/login', {
        replace: true,
        state: {
          registrationSuccess: 'Your tenant account is ready. Sign in with your new username and password.',
          username: form.username.trim(),
        },
      });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <p className="text-sm font-semibold text-[#34d399]">TENANT SIGN UP</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#e6edf7]">Create your account</h2>
          <p className="mt-2 text-sm leading-6 text-[#9fb0c9]">Set up your tenant portal to view rent and manage payments.</p>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-[#6e2d35] bg-[#38181c] p-3.5 text-sm text-[#fca5a5]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="first_name" className="mb-1.5 block text-sm font-medium text-[#cbd5e1]">First name</label>
            <input
              id="first_name"
              name="first_name"
              autoComplete="given-name"
              value={form.first_name}
              onChange={updateField}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="last_name" className="mb-1.5 block text-sm font-medium text-[#cbd5e1]">Last name</label>
            <input
              id="last_name"
              name="last_name"
              autoComplete="family-name"
              value={form.last_name}
              onChange={updateField}
              required
              className={inputClass}
            />
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="register-username" className="mb-1.5 block text-sm font-medium text-[#cbd5e1]">Username</label>
            <input
              id="register-username"
              name="username"
              autoComplete="username"
              value={form.username}
              onChange={updateField}
              required
              minLength={3}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="register-email" className="mb-1.5 block text-sm font-medium text-[#cbd5e1]">Email address</label>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={updateField}
              required
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="register-phone" className="mb-1.5 block text-sm font-medium text-[#cbd5e1]">Mobile phone number</label>
            <input
              id="register-phone"
              name="phone_number"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="0712 345 678"
              value={form.phone_number}
              onChange={updateField}
              required
              className={inputClass}
            />
            <p className="mt-1 text-xs text-[#8ca0bd]">Kenyan number used for rent payment updates.</p>
          </div>
          <div>
            <label htmlFor="register-password" className="mb-1.5 block text-sm font-medium text-[#cbd5e1]">Password</label>
            <div className="relative">
              <input
                id="register-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.password}
                onChange={updateField}
                required
                minLength={6}
                className={`${inputClass} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                className="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#8ca0bd] hover:text-[#e6edf7]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword
                  ? <EyeOff className="h-4 w-4" aria-hidden="true" />
                  : <Eye className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
            <p className="mt-1 text-xs text-[#8ca0bd]">Use at least 6 characters.</p>
          </div>
          <div>
            <label htmlFor="confirm-password" className="mb-1.5 block text-sm font-medium text-[#cbd5e1]">Confirm password</label>
            <input
              id="confirm-password"
              name="confirm_password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={form.confirm_password}
              onChange={updateField}
              required
              minLength={6}
              className={inputClass}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn-emerald flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold focus:outline-none focus:ring-4 focus:ring-emerald-500/25 disabled:cursor-wait disabled:opacity-70"
        >
          {loading ? 'Creating account…' : 'Create tenant account'}
          {!loading && <UserRoundPlus className="h-4 w-4" aria-hidden="true" />}
        </button>

        <p className="text-center text-sm text-[#9fb0c9]">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#34d399] hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
