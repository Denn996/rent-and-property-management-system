import { Building2, ShieldCheck } from 'lucide-react';

export default function AuthLayout({ children }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#0b1526] p-4 sm:p-8">
      <div className="pointer-events-none absolute -left-36 -top-32 h-96 w-96 rounded-full bg-[#1d4ed8]/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -right-20 h-[30rem] w-[30rem] rounded-full bg-[#10b981]/10 blur-3xl" />

      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-3xl border border-[#263c61] bg-[#122038] shadow-2xl shadow-[#0f2342]/10 lg:grid-cols-[1.05fr_0.95fr]">
        <aside className="relative hidden min-h-[620px] flex-col justify-between overflow-hidden bg-[#0f2342] p-10 text-[#e6edf7] lg:flex xl:p-14">
          <img
            src="/property-hero.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#0b172c]/92 via-[#102342]/85 to-[#163054]/80" />
          <div className="absolute -right-24 top-28 h-80 w-80 rounded-full border border-[#cbd5e1]/10" />
          <div className="absolute -right-12 top-40 h-56 w-56 rounded-full border border-[#cbd5e1]/10" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#122038] text-[#34d399] shadow-sm">
              <Building2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <span className="text-xl font-bold tracking-tight">Haven Rental and property Management System.</span>
          </div>
          <div className="relative max-w-md">
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#cbd5e1]/25 bg-[#e6edf7]/10 px-3 py-1.5 text-xs font-medium text-[#d1fae5]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Secure and reliable
            </span>
            <h1 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
              Your properties, in good hands.
            </h1>
            <p className="mt-5 max-w-sm text-base leading-7 text-[#cbd5e1]">
              Stay on top of rent, M-Pesa verification, and the details that keep every tenancy running smoothly.
            </p>
          </div>
          <div className="relative flex items-center justify-between gap-4">
            <p className="text-xs text-[#9fb0c9]">Comfortable viewing for admins, landlords, managers, and tenants</p>
            <span className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2 w-2 rounded-full bg-[#122038]" />
              <span className="h-2 w-2 rounded-full bg-[#c9b37e]" />
              <span className="h-2 w-2 rounded-full bg-[#6ba386]" />
              <span className="h-2 w-2 rounded-full bg-[#8fb5a3]" />
            </span>
          </div>
        </aside>

        <section className="flex items-center bg-[#122038] px-6 py-10 sm:px-12 lg:px-10 xl:px-14">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-8 flex items-center gap-3 lg:hidden">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#059669] to-[#10b981] text-white shadow-sm shadow-emerald-600/25">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-lg font-bold text-[#e6edf7]">Haven</span>
            </div>
            {children}
          </div>
        </section>
      </div>
    </div>
  );
}
