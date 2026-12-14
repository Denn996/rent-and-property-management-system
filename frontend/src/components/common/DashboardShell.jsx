import { Building2, LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import { getRoleLabel, isManagementUser } from '../../utils/authRoles';

export default function DashboardShell({ children }) {
  const { user, logout } = useAuth();
  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name || ''}`.trim()
    : user?.username || 'Account';
  const roleLabel = getRoleLabel(user);
  const isMgmt = isManagementUser(user);
  const dashboardPath = isMgmt ? '/landlord' : '/tenant';

  return (
    <div className="relative min-h-screen bg-[#0b1526] text-[#e6edf7]">
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <img
          src="/property-hero.jpg"
          alt=""
          className="h-full w-full object-cover object-center opacity-20"
        />
        <div className="absolute inset-0 bg-[#0b1526]/92" />
      </div>
      <header className="sticky top-0 z-30 border-b border-[#263c61] bg-[#122038]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#059669] to-[#10b981] text-white shadow-sm shadow-emerald-600/25">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-[#e6edf7]">Haven Rental and Property Management System</p>
              <p className="hidden text-xs text-[#9fb0c9] sm:block">Rent &amp; property management system.</p>
            </div>
          </div>

          <nav className="hidden h-12 items-center sm:flex" aria-label="Main navigation">
            <NavLink
              to={dashboardPath}
              className={({ isActive }) => `inline-flex h-full items-center gap-2 border-b-2 px-3 text-sm font-medium transition ${
                isActive
                  ? 'border-[#34d399] text-[#34d399]'
                  : 'border-transparent text-[#9fb0c9] hover:text-[#e6edf7]'
              }`}
            >
              <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
              {isMgmt ? 'Management Portal' : 'Tenant Portal'}
            </NavLink>
          </nav>

          <div className="flex items-center gap-2 sm:gap-4">
            <div className="hidden items-center gap-2.5 border-r border-[#263c61] pr-4 sm:flex">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0f332c] text-[#34d399]">
                <UserRound className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="max-w-40 truncate text-sm font-semibold text-[#e6edf7]">{displayName}</p>
                <p className="text-xs text-[#9fb0c9]">{roleLabel}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="btn-emerald-soft inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <main className="relative z-10">{children}</main>
    </div>
  );
}
