import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { rentApi } from '../../api/rentApi';

export default function MpesaReconciliationPanel({ openInvoices = [], onReconciled }) {
  const [smsText, setSmsText] = useState('');
  const [verifyMode, setVerifyMode] = useState('bulk');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyResults, setVerifyResults] = useState([]);
  const [verifySummary, setVerifySummary] = useState(null);
  const [verifyError, setVerifyError] = useState('');

  const [transactions, setTransactions] = useState([]);
  const [txFilter, setTxFilter] = useState('ALL');
  const [loadingTx, setLoadingTx] = useState(true);
  const [matchSelections, setMatchSelections] = useState({});
  const [matchingTxId, setMatchingTxId] = useState(null);
  const [txBanner, setTxBanner] = useState(null);

  const [simPhone, setSimPhone] = useState('0712345678');
  const [simAmount, setSimAmount] = useState('15000');
  const [simRoomCode, setSimRoomCode] = useState('');
  const [simLoading, setSimLoading] = useState(false);

  const loadTransactions = useCallback(async () => {
    setLoadingTx(true);
    try {
      const params = txFilter === 'ALL' ? {} : { reconciliation_status: txFilter };
      const res = await rentApi.getMpesaTransactions(params);
      setTransactions(res.data || []);
    } catch (err) {
      console.error('Failed to load M-Pesa transactions:', err);
    } finally {
      setLoadingTx(false);
    }
  }, [txFilter]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      void loadTransactions();
    }, 0);
    return () => clearTimeout(timeoutId);
  }, [loadTransactions]);

  const handleVerifySms = async (e) => {
    e.preventDefault();
    if (!smsText.trim()) return;
    setVerifying(true);
    setVerifyError('');
    setVerifyResults([]);
    setVerifySummary(null);

    try {
      if (verifyMode === 'bulk') {
        const res = await rentApi.bulkVerifyMpesaSms(smsText);
        setVerifySummary(res.data.summary);
        setVerifyResults(res.data.results || []);
      } else {
        const payload = {
          sms_text: smsText,
          ...(selectedInvoiceId ? { invoice_id: Number(selectedInvoiceId) } : {}),
        };
        const res = await rentApi.verifyMpesaSms(payload);
        setVerifyResults([res.data]);
      }
      await loadTransactions();
      if (onReconciled) onReconciled();
    } catch (err) {
      setVerifyError(err.response?.data?.error || err.response?.data?.detail || 'Could not verify M-Pesa SMS.');
    } finally {
      setVerifying(false);
    }
  };

  const handleManualReconcile = async (txId) => {
    const invoiceId = matchSelections[txId];
    if (!invoiceId) {
      setTxBanner({ type: 'error', text: 'Select a tenant invoice before matching.' });
      return;
    }
    setMatchingTxId(txId);
    try {
      const res = await rentApi.reconcileMpesaTransaction(txId, Number(invoiceId));
      setTxBanner({ type: 'success', text: res.data.message });
      await loadTransactions();
      if (onReconciled) onReconciled();
    } catch (err) {
      setTxBanner({
        type: 'error',
        text: err.response?.data?.error || 'Failed to reconcile transaction.',
      });
    } finally {
      setMatchingTxId(null);
    }
  };

  const handleSimulateC2B = async (e) => {
    e.preventDefault();
    if (!simRoomCode.trim()) return;
    setSimLoading(true);
    setTxBanner(null);
    try {
      const res = await rentApi.simulateC2BPayment({
        phone_number: simPhone,
        amount: Number(simAmount),
        bill_ref_number: simRoomCode.trim().toUpperCase(),
      });
      setTxBanner({
        type: 'success',
        text: `Daraja C2B Callback processed: ${res.data.message}`,
      });
      await loadTransactions();
      if (onReconciled) onReconciled();
    } catch (err) {
      setTxBanner({
        type: 'error',
        text: err.response?.data?.error || 'Daraja C2B simulation failed.',
      });
    } finally {
      setSimLoading(false);
    }
  };

  const badgeForRecon = (status) => {
    if (status === 'MATCHED') return 'bg-[#0f332c] text-[#6ee7b7]';
    if (status === 'UNMATCHED') return 'bg-[#332711] text-[#fcd34d]';
    if (status === 'PENDING_REVIEW') return 'bg-[#162d4d] text-[#7dd3fc]';
    return 'bg-[#38181c] text-[#fca5a5]';
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.85fr]">
        <section className="rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm sm:p-6">
          <div className="flex flex-col justify-between gap-3 border-b border-[#23385b] pb-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0f332c] text-[#6ee7b7]">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-semibold text-[#e6edf7]">
                  M-Pesa SMS Auto-Verifier &amp; Invoice Matcher
                </h2>
                <p className="text-xs text-[#9fb0c9]">
                  Eliminate manual SMS checking: paste single or multiple M-Pesa SMS messages to extract codes, detect duplicates, and reconcile against tenant invoices automatically.
                </p>
              </div>
            </div>

            <div className="flex rounded-xl border border-[#263c61] bg-[#182946] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setVerifyMode('bulk')}
                className={`rounded-lg px-3 py-1.5 transition ${
                  verifyMode === 'bulk' ? 'btn-emerald' : 'text-[#9fb0c9] hover:text-[#6ee7b7]'
                }`}
              >
                Bulk SMS
              </button>
              <button
                type="button"
                onClick={() => setVerifyMode('single')}
                className={`rounded-lg px-3 py-1.5 transition ${
                  verifyMode === 'single' ? 'btn-emerald' : 'text-[#9fb0c9] hover:text-[#6ee7b7]'
                }`}
              >
                Single SMS
              </button>
            </div>
          </div>

          <form onSubmit={handleVerifySms} className="mt-4 space-y-4">
            {verifyMode === 'single' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">
                  Target invoice (optional — auto-detected from room number or tenant phone if blank)
                </label>
                <select
                  value={selectedInvoiceId}
                  onChange={(e) => setSelectedInvoiceId(e.target.value)}
                  className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
                >
                  <option value="">Auto-detect from M-Pesa SMS (Room Code / Phone)</option>
                  {openInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      Invoice #{inv.id} • {inv.unique_room_code || inv.unit_number} • {inv.tenant_name} (Bal: KES {Number(inv.balance).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-[#cbd5e1]">
                  Paste Safaricom M-Pesa confirmation SMS message(s)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setSmsText(
                      'UA82KL9M4P Confirmed. Ksh15,000.00 paid to KILIMANI HEIGHTS. for account KH-A1 on 7/12/26 at 10:15 AM. New M-PESA balance is Ksh5,200.00.'
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#34d399] hover:underline"
                >
                  <Sparkles className="h-3 w-3" />
                  Fill sample SMS
                </button>
              </div>
              <textarea
                rows="4"
                placeholder="Example: UA82KL9M4P Confirmed. Ksh15,000.00 paid to HAVEN RENTALS. for account KH-A1 on 7/12/26 at 10:15 AM..."
                value={smsText}
                onChange={(e) => setSmsText(e.target.value)}
                required
                className="w-full rounded-xl border border-[#2c446e] bg-[#182946] p-3 font-mono text-xs text-[#e6edf7] focus:border-[#34d399] focus:bg-[#122038] focus:outline-none"
              />
            </div>

            {verifyError && (
              <div role="alert" className="flex items-center gap-2 rounded-xl border border-[#6e2d35] bg-[#38181c] p-3 text-xs font-medium text-[#fca5a5]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {verifyError}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={verifying}
                className="btn-emerald inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {verifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <ClipboardCheck className="h-4 w-4" />}
                {verifying ? 'Verifying…' : 'Verify & Reconcile Invoices'}
              </button>
            </div>
          </form>

          {verifySummary && (
            <div className="mt-4 grid grid-cols-4 gap-2 rounded-xl bg-[#182946] p-3 text-center text-xs">
              <div>
                <p className="text-[#9fb0c9]">Total</p>
                <p className="font-bold text-[#e6edf7]">{verifySummary.total}</p>
              </div>
              <div>
                <p className="text-[#6ee7b7]">Matched</p>
                <p className="font-bold text-[#6ee7b7]">{verifySummary.matched}</p>
              </div>
              <div>
                <p className="text-[#fcd34d]">Unmatched</p>
                <p className="font-bold text-[#fcd34d]">{verifySummary.unmatched}</p>
              </div>
              <div>
                <p className="text-[#fca5a5]">Duplicate/Invalid</p>
                <p className="font-bold text-[#fca5a5]">{verifySummary.duplicate + verifySummary.invalid}</p>
              </div>
            </div>
          )}

          {verifyResults.length > 0 && (
            <div className="mt-4 space-y-2">
              {verifyResults.map((res, idx) => (
                <div
                  key={`${res.receipt_code || 'res'}-${idx}`}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                    res.status === 'MATCHED'
                      ? 'border-[#1f5954] bg-[#0f332c] text-[#6ee7b7]'
                      : res.status === 'DUPLICATE' || res.status === 'INVALID'
                        ? 'border-[#6e2d35] bg-[#38181c] text-[#fca5a5]'
                        : 'border-[#5c461f] bg-[#332711] text-[#fcd34d]'
                  }`}
                >
                  {res.status === 'MATCHED' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6ee7b7]" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <div>
                    <span className="font-semibold">[{res.status}]</span> {res.message}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#263c61] bg-[#122038] p-5 shadow-sm sm:p-6">
          <div className="border-b border-[#23385b] pb-4">
            <p className="text-xs font-semibold text-[#34d399]">DARAJA C2B PAYBILL WEBHOOK</p>
            <h3 className="mt-1 text-base font-semibold text-[#e6edf7]">
              Test Daraja Auto-Reconciliation
            </h3>
            <p className="mt-1 text-xs text-[#9fb0c9]">
              Simulate a tenant paying via M-Pesa Paybill using a room’s <strong>Unique Room Number</strong> as Account Reference (BillRefNumber).
            </p>
          </div>

          <form onSubmit={handleSimulateC2B} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">
                Unique Room Number (BillRefNumber)
              </label>
              <input
                type="text"
                placeholder="e.g. KH-A1"
                value={simRoomCode}
                onChange={(e) => setSimRoomCode(e.target.value)}
                required
                className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 font-mono text-sm uppercase text-[#e6edf7]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Tenant Phone (MSISDN)</label>
              <input
                type="tel"
                value={simPhone}
                onChange={(e) => setSimPhone(e.target.value)}
                required
                className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#cbd5e1]">Amount Paid (KES)</label>
              <input
                type="number"
                min="1"
                value={simAmount}
                onChange={(e) => setSimAmount(e.target.value)}
                required
                className="w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2.5 text-sm text-[#e6edf7]"
              />
            </div>
            <button
              type="submit"
              disabled={simLoading}
              className="btn-emerald-dark flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {simLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Simulate Daraja C2B Callback
            </button>
          </form>
        </section>
      </div>

      <section className="overflow-hidden rounded-2xl border border-[#263c61] bg-[#122038] shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-[#23385b] p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-lg font-semibold text-[#e6edf7]">
              Daraja &amp; M-Pesa Reconciliation Log
            </h3>
            <p className="text-xs text-[#9fb0c9]">
              Review all STK Push, C2B Paybill callbacks, and SMS-verified payments. Match any unmatched entries in one click.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={txFilter}
              onChange={(e) => setTxFilter(e.target.value)}
              aria-label="Filter transactions by reconciliation status"
              className="rounded-xl border border-[#2c446e] bg-[#182946] px-3 py-2 text-xs font-medium text-[#e6edf7]"
            >
              <option value="ALL">All Transactions</option>
              <option value="UNMATCHED">Unmatched Only</option>
              <option value="PENDING_REVIEW">Pending Tenant Proofs</option>
              <option value="MATCHED">Matched &amp; Reconciled</option>
            </select>
            <button
              type="button"
              onClick={() => void loadTransactions()}
              className="btn-emerald-soft inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {txBanner && (
          <div
            role={txBanner.type === 'error' ? 'alert' : 'status'}
            className={`m-4 rounded-xl border p-3 text-xs font-medium ${
              txBanner.type === 'success'
                ? 'border-[#1f5954] bg-[#0f332c] text-[#6ee7b7]'
                : 'border-[#6e2d35] bg-[#38181c] text-[#fca5a5]'
            }`}
          >
            {txBanner.text}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#182946] text-xs uppercase text-[#9fb0c9]">
              <tr>
                <th className="px-4 py-3">Receipt / Ref</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Payer &amp; Phone</th>
                <th className="px-4 py-3">Account Ref</th>
                <th className="px-4 py-3 text-right">Amount (KES)</th>
                <th className="px-4 py-3">Matched Invoice</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Reconcile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#23385b]">
              {loadingTx ? (
                <tr>
                  <td colSpan="8" className="px-4 py-8 text-center text-[#9fb0c9]">
                    Loading M-Pesa transactions…
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-4 py-8 text-center text-[#9fb0c9]">
                    No M-Pesa transactions recorded yet.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const needsMatch = tx.reconciliation_status !== 'MATCHED' && tx.status !== 'FAILED';
                  return (
                    <tr key={tx.id} className="hover:bg-[#182946]/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#6ee7b7]">
                        {tx.mpesa_receipt_number || tx.checkout_request_id}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#9fb0c9]">{tx.transaction_type}</td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-medium text-[#e6edf7]">{tx.payer_name || 'M-Pesa User'}</div>
                        <div className="text-xs text-[#8ca0bd]">{tx.phone_number || '—'}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#cbd5e1]">
                        {tx.account_reference || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#e6edf7]">
                        {Number(tx.amount).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {tx.invoice_number ? (
                          <div>
                            <span className="font-semibold text-[#e6edf7]">Invoice #{tx.invoice_number}</span>
                            <div className="text-[#9fb0c9]">
                              {tx.unique_room_code || tx.unit_number} • {tx.tenant_name}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[#788ba8]">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeForRecon(tx.reconciliation_status)}`}>
                          {tx.reconciliation_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {needsMatch ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <select
                              value={matchSelections[tx.id] ?? (tx.invoice_number || '')}
                              onChange={(e) =>
                                setMatchSelections((prev) => ({ ...prev, [tx.id]: e.target.value }))
                              }
                              aria-label={`Select invoice for transaction ${tx.id}`}
                              className="max-w-44 rounded-lg border border-[#2c446e] bg-[#182946] px-2 py-1 text-xs text-[#e6edf7]"
                            >
                              <option value="">Select invoice…</option>
                              {openInvoices.map((inv) => (
                                <option key={inv.id} value={inv.id}>
                                  #{inv.id} {inv.unique_room_code || inv.unit_number} ({inv.tenant_name})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={matchingTxId === tx.id}
                              onClick={() => void handleManualReconcile(tx.id)}
                              className="btn-emerald rounded-lg px-2.5 py-1 text-xs font-semibold disabled:opacity-50"
                            >
                              {matchingTxId === tx.id ? '…' : 'Match'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[#788ba8]">Done</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
