import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  Clock,
  CreditCard,
  Home,
  Loader2,
  MapPin,
  Receipt,
  ShieldCheck,
} from 'lucide-react';
import { rentApi } from '../../api/rentApi';
import AreaRentalsExplorer from '../../components/common/AreaRentalsExplorer';
import MpesaPaymentModal from '../../components/common/MpesaPaymentModal';

export default function TenantDashboard() {
  const [invoices, setInvoices] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [smsProofInvoice, setSmsProofInvoice] = useState(null);
  const [smsProofText, setSmsProofText] = useState('');
  const [smsSubmitting, setSmsSubmitting] = useState(false);
  const [smsBanner, setSmsBanner] = useState(null);

  const fetchTenantData = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, txRes, bookingsRes] = await Promise.all([
        rentApi.getTenantInvoices(),
        rentApi.getTenantTransactions(),
        rentApi.getBookings().catch(() => ({ data: [] })),
      ]);
      setInvoices(invRes.data || []);
      setTransactions(txRes.data || []);
      setBookings(bookingsRes.data || []);
      setLoadError('');
    } catch (err) {
      console.error('Failed to load tenant portal data:', err);
      setLoadError(
        err.response?.data?.detail ||
          err.message ||
          'We could not load your tenancy details. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void fetchTenantData();
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [fetchTenantData]);

  const handleSubmitSmsProof = async (e) => {
    e.preventDefault();
    if (!smsProofInvoice || !smsProofText.trim()) return;
    setSmsSubmitting(true);
    setSmsBanner(null);
    try {
      const res = await rentApi.verifyMpesaSms({
        sms_text: smsProofText.trim(),
        invoice_id: smsProofInvoice.id,
        account_reference: smsProofInvoice.unique_room_code,
      });
      setSmsBanner({ type: 'success', text: res.data.message });
      setSmsProofInvoice(null);
      setSmsProofText('');
      await fetchTenantData();
    } catch (err) {
      setSmsBanner({
        type: 'error',
        text: err.response?.data?.error || err.response?.data?.message || 'Could not verify SMS.',
      });
    } finally {
      setSmsSubmitting(false);
    }
  };

  const getStatusBadge = (status) => {
    const map = {
      PAID: { style: 'bg-[#0f332c] text-[#6ee7b7]', icon: CheckCircle, label: 'Paid' },
      PARTIAL: { style: 'bg-[#332711] text-[#fcd34d]', icon: Clock, label: 'Partial' },
      UNPAID: { style: 'bg-[#162d4d] text-[#7dd3fc]', icon: Clock, label: 'Due' },
      OVERDUE: { style: 'bg-[#38181c] text-[#fca5a5]', icon: AlertTriangle, label: 'Overdue' },
    };
    const config = map[status] || map.UNPAID;
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${config.style}`}>
        <Icon className="h-3.5 w-3.5" />
        {config.label}
      </span>
    );
  };

  const activeInvoices = invoices.filter((inv) => inv.status !== 'PAID');
  const totalBalanceDue = activeInvoices.reduce((acc, inv) => acc + Number(inv.balance || 0), 0);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8" role="status" aria-live="polite">
        <div className="h-52 animate-pulse rounded-3xl bg-[#182946]" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-52 animate-pulse rounded-2xl bg-[#122038] shadow-sm" />
          <div className="h-52 animate-pulse rounded-2xl bg-[#122038] shadow-sm" />
        </div>
        <p className="flex items-center justify-center gap-2 text-sm text-[#9fb0c9]">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading your rent portal…
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-7 px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
      {loadError && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-[#6e2d35] bg-[#38181c] p-4 text-sm text-[#fca5a5] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchTenantData();
            }}
            className="rounded-lg border border-[#7f353d] px-3 py-1.5 font-semibold hover:bg-[#4a2025]"
          >
            Try again
          </button>
        </div>
      )}

      {/* Header Summary Card */}
      <div className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f2342] via-[#163159] to-[#1e4070] p-6 text-[#e6edf7] shadow-xl shadow-[#0f2342]/15 sm:flex-row sm:items-center sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-20 h-72 w-72 rounded-full border border-[#cbd5e1]/10" />
        <div className="pointer-events-none absolute -right-2 -top-12 h-56 w-56 rounded-full border border-[#cbd5e1]/10" />
        <div>
          <div className="relative flex items-center gap-2 text-[#cbd5e1]">
            <Home className="h-4 w-4" aria-hidden="true" />
            <span className="text-sm font-medium">TENANT RENT &amp; ROOM PORTAL</span>
          </div>
          <h1 className="relative mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            {loadError ? '—' : `KES ${totalBalanceDue.toLocaleString()}`}
          </h1>
          <p className="relative mt-1 text-sm text-[#cbd5e1]">
            {loadError
              ? 'Balance details are temporarily unavailable.'
              : `Total balance due across ${activeInvoices.length} open invoice${activeInvoices.length === 1 ? '' : 's'}`}
          </p>
        </div>
        {activeInvoices.length > 0 && (
          <button
            onClick={() => {
              setSelectedInvoice(activeInvoices[0]);
              setIsModalOpen(true);
            }}
            className="btn-emerald-hero relative inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
          >
            <CreditCard className="h-4 w-4" />
            Pay Current Rent via M-Pesa
          </button>
        )}
      </div>

      {smsBanner && (
        <div
          role={smsBanner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between rounded-xl border p-4 text-sm font-medium ${
            smsBanner.type === 'success'
              ? 'border-[#1f5954] bg-[#0f332c] text-[#6ee7b7]'
              : 'border-[#6e2d35] bg-[#38181c] text-[#fca5a5]'
          }`}
        >
          <span>{smsBanner.text}</span>
          <button type="button" onClick={() => setSmsBanner(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* My Room Bookings */}
      {bookings.length > 0 && (
        <section className="rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm">
          <h2 className="text-base font-semibold text-[#e6edf7]">My Room Bookings</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {bookings.map((b) => (
              <div key={b.id} className="rounded-xl border border-[#263c61] bg-[#182946] p-3.5 text-sm">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-[#1b3358] px-2 py-0.5 font-mono text-xs font-semibold text-[#122038]">
                    #{b.unique_room_code}
                  </span>
                  <span className="rounded-full bg-[#162d4d] px-2.5 py-0.5 text-xs font-semibold text-[#7dd3fc]">
                    {b.status}
                  </span>
                </div>
                <p className="mt-2 font-semibold text-[#e6edf7]">
                  {b.property_name} — Room {b.unit_number}
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-[#9fb0c9]">
                  <MapPin className="h-3.5 w-3.5" />
                  {b.property_location}
                </p>
                <p className="mt-1 text-xs text-[#9fb0c9]">Move-in: {b.move_in_date}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Area Rental Houses, Available vs Booked Rooms, Unique Numbers & Reviews */}
      <AreaRentalsExplorer onBookingSuccess={fetchTenantData} />

      {/* Active & Itemized Invoices */}
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#e6edf7]">Open invoices</h2>
            <p className="mt-1 text-sm text-[#9fb0c9]">
              Pay via M-Pesa STK Push or submit an M-Pesa confirmation SMS using your unique room number.
            </p>
          </div>
          <span className="rounded-full border border-[#263c61] bg-[#122038] px-3 py-1 text-xs font-semibold text-[#9fb0c9] shadow-sm">
            {loadError ? 'Unavailable' : `${activeInvoices.length} open`}
          </span>
        </div>

        {loadError ? (
          <div className="rounded-2xl border border-dashed border-[#2c446e] bg-[#122038] p-8 text-center text-sm text-[#9fb0c9]">
            Your invoice details will appear here once they can be loaded.
          </div>
        ) : activeInvoices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#1f5954] bg-[#0f332c]/70 p-8 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#122038] text-[#6ee7b7] shadow-sm">
              <CheckCircle className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 font-semibold text-[#e6edf7]">You’re all caught up</p>
            <p className="mt-1 text-sm text-[#9fb0c9]">All rent invoices are settled. There are no pending balances.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {activeInvoices.map((inv) => (
              <div key={inv.id} className="flex flex-col justify-between rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm shadow-[#0f2342]/[0.03]">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#e6edf7]">
                      {inv.billing_month} • {inv.property_name}
                    </span>
                    {getStatusBadge(inv.status)}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#9fb0c9]">
                    <span className="rounded bg-[#1b3358] px-2 py-0.5 font-mono font-semibold text-[#122038]">
                      #{inv.unique_room_code || inv.unit_number}
                    </span>
                    <span>Room {inv.unit_number}</span>
                    <span>• Due: {inv.due_date}</span>
                    {inv.paybill_or_till && <span>• Paybill/Till: {inv.paybill_or_till}</span>}
                    {inv.account_number && <span>• Acc: {inv.account_number}</span>}
                  </div>

                  <div className="mt-4 space-y-2 border-y border-[#23385b] py-4 text-sm">
                    <div className="flex justify-between text-[#9fb0c9]">
                      <span>Base Rent</span>
                      <span>KES {Number(inv.base_rent || 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-[#9fb0c9]">
                      <span>Paid So Far</span>
                      <span>KES {Number(inv.amount_paid || 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between pt-1.5 font-semibold text-[#e6edf7]">
                      <span>Remaining Balance</span>
                      <span>KES {Number(inv.balance).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <button
                    onClick={() => {
                      setSelectedInvoice(inv);
                      setIsModalOpen(true);
                    }}
                    className="btn-emerald flex-1 rounded-xl py-2.5 text-sm font-semibold"
                  >
                    Pay KES {Number(inv.balance).toLocaleString()} via M-Pesa
                  </button>
                  <button
                    type="button"
                    onClick={() => setSmsProofInvoice(inv)}
                    className="btn-emerald-soft inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#34d399]" />
                    Submit SMS Proof
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* M-Pesa Transaction Receipts */}
      <div className="overflow-hidden rounded-2xl border border-[#263c61] bg-[#122038] shadow-sm shadow-[#0f2342]/[0.03]">
        <div className="flex items-center gap-3 border-b border-[#23385b] px-5 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f332c] text-[#6ee7b7]">
            <Receipt className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-[#e6edf7]">Payment history</h2>
            <p className="mt-0.5 text-xs text-[#9fb0c9]">Confirmed Daraja &amp; M-Pesa receipts</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#182946] text-xs uppercase text-[#9fb0c9]">
              <tr>
                <th className="px-5 py-3">M-Pesa Code</th>
                <th className="px-5 py-3">Room ID</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Phone</th>
                <th className="px-5 py-3">Invoice</th>
                <th className="px-5 py-3 text-right">Amount Paid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#23385b]">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-5 py-6 text-center text-[#9fb0c9]">
                    {loadError
                      ? 'Payment history is temporarily unavailable.'
                      : 'No confirmed M-Pesa payments yet. Your receipts will appear here after payment.'}
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#182946]/70">
                    <td className="px-5 py-3.5 font-mono font-semibold text-[#6ee7b7]">
                      {tx.mpesa_receipt_number}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#cbd5e1]">
                      {tx.unique_room_code || '—'}
                    </td>
                    <td className="px-5 py-3.5 text-[#9fb0c9]">
                      {tx.transaction_date ? new Date(tx.transaction_date).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-[#9fb0c9]">{tx.phone_number}</td>
                    <td className="px-5 py-3.5 text-[#9fb0c9]">#{tx.invoice_number}</td>
                    <td className="px-5 py-3.5 text-right font-medium text-[#e6edf7]">
                      KES {Number(tx.amount).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Submit M-Pesa SMS Proof Modal */}
      {smsProofInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040914]/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitSmsProof}
            className="w-full max-w-md space-y-4 rounded-3xl border border-[#263c61] bg-[#122038] p-6 shadow-2xl"
          >
            <div>
              <h3 className="text-lg font-semibold text-[#e6edf7]">Submit M-Pesa SMS Confirmation</h3>
              <p className="mt-1 text-xs text-[#9fb0c9]">
                Paste the M-Pesa confirmation SMS you received after paying for Room #{smsProofInvoice.unique_room_code}.
              </p>
              {(smsProofInvoice.paybill_or_till || smsProofInvoice.account_number) && (
                <div className="mt-2.5 rounded-xl border border-[#1f5954] bg-[#0f332c] px-3 py-2 text-xs text-[#6ee7b7]">
                  <span className="font-semibold">Payment Details: </span>
                  {smsProofInvoice.paybill_or_till && (
                    <span className="font-mono">Paybill/Till {smsProofInvoice.paybill_or_till}</span>
                  )}
                  {smsProofInvoice.paybill_or_till && smsProofInvoice.account_number && <span> • </span>}
                  {smsProofInvoice.account_number && (
                    <span className="font-mono">Account {smsProofInvoice.account_number}</span>
                  )}
                </div>
              )}
            </div>
            <textarea
              rows="4"
              placeholder="Paste full M-Pesa SMS here..."
              value={smsProofText}
              onChange={(e) => setSmsProofText(e.target.value)}
              required
              className="w-full rounded-xl border border-[#2c446e] bg-[#182946] p-3 font-mono text-xs text-[#e6edf7]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSmsProofInvoice(null)}
                className="btn-emerald-soft rounded-xl px-4 py-2 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={smsSubmitting}
                className="btn-emerald rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {smsSubmitting ? 'Submitting…' : 'Verify SMS'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* STK Push Modal */}
      <MpesaPaymentModal
        key={`${selectedInvoice?.id || 'none'}-${isModalOpen}`}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        invoice={selectedInvoice}
        onPaymentSuccess={() => fetchTenantData()}
      />
    </div>
  );
}
