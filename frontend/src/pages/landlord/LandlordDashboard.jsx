import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  DoorOpen,
  FilePlus2,
  Loader2,
  Search,
  Send,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { rentApi } from '../../api/rentApi';
import MpesaReconciliationPanel from '../../components/landlord/MpesaReconciliationPanel';
import RentalInventoryManager from '../../components/landlord/RentalInventoryManager';
import { useAuth } from '../../context/useAuth';

export default function LandlordDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('overview'); // overview | inventory | mpesa
  const [stats, setStats] = useState({
    total_properties: 0,
    total_rooms: 0,
    available_rooms: 0,
    booked_rooms: 0,
    rent_collected: 0,
    pending_balance: 0,
    unmatched_mpesa_count: 0,
  });
  const [properties, setProperties] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [actionLoading, setActionLoading] = useState('');
  const [bannerMessage, setBannerMessage] = useState(null);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [statsRes, ledgerRes, propertiesRes] = await Promise.all([
        rentApi.getLandlordSummary(),
        rentApi.getLandlordLedger(),
        rentApi.getBuildings(),
      ]);
      setStats(statsRes.data);
      setLedger(ledgerRes.data);
      setProperties(propertiesRes.data);
      setLoadError('');
    } catch (err) {
      console.error('Error loading management dashboard:', err);
      setLoadError(
        err.response?.data?.detail ||
          err.message ||
          'We could not load your dashboard. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void fetchDashboardData();
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [fetchDashboardData]);

  const notify = (type, text) => {
    setBannerMessage({ type, text });
    setTimeout(() => setBannerMessage(null), 5000);
  };

  const handleGenerateInvoices = async () => {
    setActionLoading('invoices');
    try {
      const res = await rentApi.generateMonthlyInvoices();
      const data = res.data;
      notify('success', data.message || `Generated ${data.created_count || 0} monthly rent invoices.`);
      await fetchDashboardData();
    } catch (err) {
      notify('error', err.response?.data?.detail || err.message || 'Failed to generate invoices');
    } finally {
      setActionLoading('');
    }
  };

  const handleSendSmsReminders = async (invoiceId = null) => {
    const key = invoiceId ? `sms-${invoiceId}` : 'sms-bulk';
    setActionLoading(key);
    try {
      const res = await rentApi.sendRentReminders(
        invoiceId ? { invoice_id: invoiceId } : { overdue_only: false }
      );
      notify('success', res.data?.message || 'SMS rent reminders dispatched.');
    } catch (err) {
      notify('error', err.response?.data?.detail || err.message || 'SMS dispatch failed');
    } finally {
      setActionLoading('');
    }
  };

  const filteredLedger = ledger.filter((row) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      row.tenant_name?.toLowerCase().includes(q) ||
      row.unit_number?.toLowerCase().includes(q) ||
      row.unique_room_code?.toLowerCase().includes(q) ||
      row.property_name?.toLowerCase().includes(q) ||
      row.property_location?.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'ALL' || row.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const openInvoices = ledger.filter((row) => row.status !== 'PAID');
  const isAdmin = Boolean(
    user?.is_superuser ||
    user?.is_staff ||
    (user?.effective_role || user?.role || '').toUpperCase() === 'ADMIN'
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
      {/* Header & Primary Actions */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <p className="text-sm font-semibold text-[#34d399]">
            {isAdmin ? 'ADMIN & AREA RENTALS CONTROL' : 'LANDLORD & MANAGER PORTAL'}
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#e6edf7]">
            Rent &amp; M-Pesa Management
          </h1>
          <p className="mt-1 text-sm text-[#9fb0c9]">
            Manage rental houses in your area, track available vs booked rooms, and auto-verify M-Pesa payments against tenant invoices.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={handleGenerateInvoices}
            disabled={actionLoading === 'invoices'}
            className="btn-emerald-soft inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            {actionLoading === 'invoices' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FilePlus2 className="h-4 w-4 text-[#34d399]" />
            )}
            Generate invoices
          </button>

          <button
            onClick={() => handleSendSmsReminders()}
            disabled={actionLoading === 'sms-bulk'}
            className="btn-emerald inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            {actionLoading === 'sms-bulk' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Send rent reminders
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-[#263c61] bg-[#122038] p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'overview'
              ? 'btn-emerald'
              : 'text-[#9fb0c9] hover:bg-[#1a2d4d] hover:text-[#6ee7b7]'
          }`}
        >
          <Wallet className="h-4 w-4" />
          Overview &amp; Rent Ledger
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('inventory')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'inventory'
              ? 'btn-emerald'
              : 'text-[#9fb0c9] hover:bg-[#1a2d4d] hover:text-[#6ee7b7]'
          }`}
        >
          <Building2 className="h-4 w-4" />
          Rental Houses &amp; Rooms ({stats.available_rooms} available / {stats.booked_rooms} booked)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('mpesa')}
          className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeTab === 'mpesa'
              ? 'btn-emerald'
              : 'text-[#9fb0c9] hover:bg-[#1a2d4d] hover:text-[#6ee7b7]'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          M-Pesa SMS Verification &amp; Daraja
          {stats.unmatched_mpesa_count > 0 && (
            <span className="rounded-full bg-[#423012] px-2 py-0.5 text-xs font-bold text-[#fcd34d]">
              {stats.unmatched_mpesa_count}
            </span>
          )}
        </button>
      </div>

      {bannerMessage && (
        <div
          role={bannerMessage.type === 'error' ? 'alert' : 'status'}
          aria-live="polite"
          className={`flex items-center gap-2 rounded-xl border p-4 text-sm font-medium ${
            bannerMessage.type === 'success'
              ? 'border-[#1f5954] bg-[#0f332c] text-[#6ee7b7]'
              : 'border-[#6e2d35] bg-[#38181c] text-[#fca5a5]'
          }`}
        >
          {bannerMessage.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {bannerMessage.text}
        </div>
      )}

      {loadError && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-[#6e2d35] bg-[#38181c] p-4 text-sm text-[#fca5a5] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsLoading(true);
              void fetchDashboardData();
            }}
            className="rounded-lg border border-[#7f353d] px-3 py-1.5 font-semibold hover:bg-[#4a2025]"
          >
            Try again
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm shadow-[#0f2342]/[0.03]">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#9fb0c9]">Area Rental Houses</span>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#162d4d] text-[#7dd3fc]">
              <Building2 className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-[#e6edf7]">
            {isLoading ? '—' : stats.total_properties}
          </p>
          <p className="mt-1 text-xs text-[#8ca0bd]">{stats.total_rooms} total rooms listed</p>
        </div>

        <div className="rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm shadow-[#0f2342]/[0.03]">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#9fb0c9]">Room Availability</span>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f332c] text-[#6ee7b7]">
              <DoorOpen className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-[#6ee7b7]">
            {isLoading ? '—' : stats.available_rooms}
            <span className="ml-2 text-sm font-medium text-[#9fb0c9]">available</span>
          </p>
          <p className="mt-1 text-xs text-[#8ca0bd]">{stats.booked_rooms} already booked / occupied</p>
        </div>

        <div className="rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm shadow-[#0f2342]/[0.03]">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#9fb0c9]">Rent Collected (Month)</span>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f332c] text-[#6ee7b7]">
              <Wallet className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-[#6ee7b7]">
            {isLoading ? '—' : `KES ${Number(stats.rent_collected || 0).toLocaleString()}`}
          </p>
          <p className="mt-1 text-xs text-[#8ca0bd]">Verified Daraja &amp; M-Pesa payments</p>
        </div>

        <div className="rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm shadow-[#0f2342]/[0.03]">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[#9fb0c9]">Pending Balances</span>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#332711] text-[#fcd34d]">
              <AlertCircle className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-semibold tracking-tight text-[#fcd34d]">
            {isLoading ? '—' : `KES ${Number(stats.pending_balance || 0).toLocaleString()}`}
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('mpesa')}
            className="mt-1 text-xs font-semibold text-[#34d399] hover:underline"
          >
            {stats.unmatched_mpesa_count > 0
              ? `${stats.unmatched_mpesa_count} M-Pesa payment(s) awaiting review →`
              : 'Open M-Pesa SMS Verifier →'}
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'inventory' && (
        <RentalInventoryManager properties={properties} onRefresh={fetchDashboardData} />
      )}

      {activeTab === 'mpesa' && (
        <MpesaReconciliationPanel
          openInvoices={openInvoices}
          onReconciled={fetchDashboardData}
        />
      )}

      {activeTab === 'overview' && (
        <div className="overflow-hidden rounded-2xl border border-[#263c61] bg-[#122038] shadow-sm shadow-[#0f2342]/[0.03]">
          <div className="flex flex-col justify-between gap-3 border-b border-[#23385b] p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-semibold text-[#e6edf7]">Rent Ledger &amp; Verified Receipts</h2>
              <p className="mt-1 text-sm text-[#9fb0c9]">
                {ledger.length} invoice{ledger.length === 1 ? '' : 's'} tracked with unique room numbers and M-Pesa references
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <div className="relative">
                <Search className="absolute top-2.5 left-3 h-4 w-4 text-[#788ba8]" />
                <input
                  type="text"
                  placeholder="Search tenant, #room code, house..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  aria-label="Search tenant, room code, or house"
                  className="rounded-xl border border-[#2c446e] bg-[#182946] py-2 pr-3 pl-9 text-sm text-[#e6edf7] focus:border-[#34d399] focus:bg-[#122038] focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter invoices by status"
                className="rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2 text-sm text-[#e6edf7]"
              >
                <option value="ALL">All Statuses</option>
                <option value="PAID">Paid</option>
                <option value="PARTIAL">Partial</option>
                <option value="UNPAID">Unpaid</option>
                <option value="OVERDUE">Overdue</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#182946] text-xs uppercase text-[#9fb0c9]">
                <tr>
                  <th className="px-5 py-3">House / Unique Room</th>
                  <th className="px-5 py-3">Tenant</th>
                  <th className="px-5 py-3">Month</th>
                  <th className="px-5 py-3 text-right">Billed (KES)</th>
                  <th className="px-5 py-3 text-right">Balance (KES)</th>
                  <th className="px-5 py-3">M-Pesa Ref</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23385b]">
                {filteredLedger.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="px-5 py-8 text-center text-[#9fb0c9]">
                      {isLoading
                        ? 'Loading your rent ledger…'
                        : ledger.length === 0
                          ? 'No invoices yet. Add rooms, assign tenants, and generate monthly invoices.'
                          : 'No ledger records match your search or status filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredLedger.map((row) => (
                    <tr key={row.id} className="hover:bg-[#182946]/70">
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-[#e6edf7]">{row.property_name}</div>
                        <div className="flex items-center gap-1.5 text-xs text-[#9fb0c9]">
                          <span className="rounded bg-[#1b3358] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#122038]">
                            #{row.unique_room_code || row.unit_number}
                          </span>
                          <span>Room {row.unit_number}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="text-[#e6edf7]">{row.tenant_name}</div>
                        <div className="text-xs text-[#8ca0bd]">{row.tenant_phone}</div>
                      </td>
                      <td className="px-5 py-3.5 text-[#9fb0c9]">{row.billing_month}</td>
                      <td className="px-5 py-3.5 text-right text-[#cbd5e1]">
                        {Number(row.amount_due).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-[#e6edf7]">
                        {Number(row.balance).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-[#6ee7b7]">
                        {row.latest_mpesa_receipt || '—'}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            row.status === 'PAID'
                              ? 'bg-[#0f332c] text-[#6ee7b7]'
                              : row.status === 'OVERDUE'
                                ? 'bg-[#38181c] text-[#fca5a5]'
                                : row.status === 'UNPAID'
                                  ? 'bg-[#162d4d] text-[#7dd3fc]'
                                  : 'bg-[#332711] text-[#fcd34d]'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {row.status !== 'PAID' && (
                          <button
                            onClick={() => handleSendSmsReminders(row.id)}
                            disabled={actionLoading === `sms-${row.id}`}
                            className="btn-emerald-soft inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold disabled:opacity-50"
                            title="Send SMS Reminder"
                          >
                            <Send className="h-3 w-3" />
                            Remind
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
