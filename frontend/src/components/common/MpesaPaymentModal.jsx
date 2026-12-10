import { useCallback, useEffect, useRef, useState } from 'react';
import { X, Smartphone, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { rentApi } from '../../api/rentApi';

export default function MpesaPaymentModal({ isOpen, onClose, invoice, onPaymentSuccess }) {
  const [phone, setPhone] = useState(invoice?.tenant_phone || '');
  const [amount, setAmount] = useState(invoice?.balance || invoice?.amount_due || '');
  const [status, setStatus] = useState('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [receiptNumber, setReceiptNumber] = useState('');
  const pollIntervalRef = useRef(null);
  const pollCountRef = useRef(0);

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  const formatKenyanPhone = (raw) => {
    const cleaned = raw.replace(/\D/g, '');
    if (cleaned.startsWith('254') && cleaned.length === 12) return cleaned;
    if ((cleaned.startsWith('07') || cleaned.startsWith('01')) && cleaned.length === 10) {
      return '254' + cleaned.slice(1);
    }
    if ((cleaned.startsWith('7') || cleaned.startsWith('1')) && cleaned.length === 9) {
      return '254' + cleaned;
    }
    return null;
  };

  const pollTransactionStatus = (checkoutRequestId) => {
    setStatus('polling');
    setStatusMessage('STK Push sent! Check your phone and enter your M-Pesa PIN.');
    pollCountRef.current = 0;

    pollIntervalRef.current = setInterval(async () => {
      pollCountRef.current += 1;
      if (pollCountRef.current > 20) {
        stopPolling();
        setStatus('failed');
        setStatusMessage('Payment confirmation timed out. If you entered your PIN, refresh shortly to check your receipt.');
        return;
      }

      try {
        const res = await rentApi.checkMpesaStatus(checkoutRequestId);
        const data = res.data;

        if (data.status === 'COMPLETED' || data.result_code === 0) {
          stopPolling();
          setStatus('success');
          setReceiptNumber(data.mpesa_receipt_number || 'CONFIRMED');
          setStatusMessage('Rent payment verified and recorded!');
          if (onPaymentSuccess) onPaymentSuccess(data);
        } else if (data.status === 'FAILED' || (data.result_code !== undefined && data.result_code !== null && data.result_code !== 0)) {
          stopPolling();
          setStatus('failed');
          setStatusMessage(data.result_desc || 'Transaction cancelled or failed.');
        }
      } catch (err) {
        console.error('Polling error:', err);
      }
    }, 3000);
  };

  const handleInitiatePayment = async (e) => {
    e.preventDefault();
    const formattedPhone = formatKenyanPhone(phone);

    if (!formattedPhone) {
      setStatus('failed');
      setStatusMessage('Enter a valid Kenyan mobile number (e.g., 0712345678 or 0110123456).');
      return;
    }

    if (!amount || Number(amount) <= 0) {
      setStatus('failed');
      setStatusMessage('Enter a valid amount in KES.');
      return;
    }

    setStatus('initiating');
    setStatusMessage('Connecting to Safaricom Daraja...');

    try {
      const response = await rentApi.initiateStkPush({
        invoice_id: invoice?.id,
        phone_number: formattedPhone,
        amount: Math.ceil(Number(amount)),
      });

      const data = response.data;

      if (data.CheckoutRequestID || data.checkout_request_id) {
        pollTransactionStatus(data.CheckoutRequestID || data.checkout_request_id);
      } else {
        throw new Error(data.error || data.errorMessage || 'No CheckoutRequestID returned from server.');
      }
    } catch (err) {
      setStatus('failed');
      setStatusMessage(err.response?.data?.detail || err.response?.data?.error || err.message);
    }
  };

  if (!isOpen || !invoice) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040914]/75 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mpesa-payment-title"
        className="w-full max-w-md rounded-3xl border border-[#263c61] bg-[#122038] p-6 shadow-2xl shadow-[#0f2342]/20"
      >
        <div className="flex items-center justify-between border-b border-[#23385b] pb-4">
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-[#0f332c] p-2 text-[#6ee7b7]">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h3 id="mpesa-payment-title" className="text-lg font-semibold text-[#e6edf7]">Lipa na M-Pesa</h3>
              <p className="text-xs text-[#9fb0c9]">
                Invoice #{invoice.invoice_number || invoice.id}
                {invoice.unique_room_code ? ` • Room #${invoice.unique_room_code}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopPolling();
              onClose();
            }}
            className="rounded-lg p-1 text-[#8ca0bd] hover:bg-[#1f3354] hover:text-[#e6edf7]"
            aria-label="Close payment dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleInitiatePayment} className="mt-5 space-y-4">
          {(invoice.paybill_or_till || invoice.account_number) && (
            <div className="rounded-xl border border-[#1f5954] bg-[#0f332c] p-3 text-xs text-[#6ee7b7]">
              <p className="font-semibold">Manual M-Pesa Paybill / Till Details</p>
              <p className="mt-1 font-mono">
                {invoice.paybill_or_till ? `Paybill/Till: ${invoice.paybill_or_till}` : ''}
                {invoice.paybill_or_till && invoice.account_number ? ' • ' : ''}
                {invoice.account_number ? `Account No: ${invoice.account_number}` : ''}
              </p>
              <p className="mt-1 text-[11px] text-[#7dd3fc]">
                If you pay directly via M-Pesa Paybill/Till, use “Submit SMS Proof” on your invoice to verify.
              </p>
            </div>
          )}
          <div>
            <label htmlFor="mpesa-phone" className="block text-sm font-medium text-[#cbd5e1]">M-Pesa phone number</label>
            <input
              id="mpesa-phone"
              type="tel"
              placeholder="0712 345 678"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={status === 'initiating' || status === 'polling' || status === 'success'}
              className="mt-1 w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-3 text-sm text-[#e6edf7] focus:border-[#34d399] focus:bg-[#122038] focus:outline-none focus:ring-4 focus:ring-[#34d399]/15 disabled:opacity-60"
              required
            />
          </div>

          <div>
            <label htmlFor="mpesa-amount" className="block text-sm font-medium text-[#cbd5e1]">Amount to pay (KES)</label>
            <input
              id="mpesa-amount"
              type="number"
              min="1"
              max={invoice.balance}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={status === 'initiating' || status === 'polling' || status === 'success'}
              className="mt-1 w-full rounded-xl border border-[#2c446e] bg-[#182946] px-3.5 py-3 text-sm font-semibold text-[#e6edf7] focus:border-[#34d399] focus:bg-[#122038] focus:outline-none focus:ring-4 focus:ring-[#34d399]/15 disabled:opacity-60"
              required
            />
            <p className="mt-1 text-xs text-[#9fb0c9]">
              Outstanding Balance: KES {Number(invoice.balance || 0).toLocaleString()}
            </p>
          </div>

          {status !== 'idle' && (
            <div
              role={status === 'failed' ? 'alert' : 'status'}
              aria-live="polite"
              className={`flex items-start gap-3 rounded-xl border p-3.5 text-sm ${
                status === 'success'
                  ? 'border-[#1f5954] bg-[#0f332c] text-[#6ee7b7]'
                  : status === 'failed'
                  ? 'border-[#6e2d35] bg-[#38181c] text-[#fca5a5]'
                  : 'border-[#284a70] bg-[#162d4d] text-[#7dd3fc]'
              }`}
            >
              {(status === 'initiating' || status === 'polling') && (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
              )}
              {status === 'success' && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6ee7b7]" />}
              {status === 'failed' && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#fca5a5]" />}
              <div>
                <p className="font-medium">{statusMessage}</p>
                {receiptNumber && (
                  <p className="mt-1 font-mono text-xs font-semibold">Receipt: {receiptNumber}</p>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                stopPolling();
                onClose();
              }}
              className="btn-emerald-soft rounded-xl px-4 py-2.5 text-sm font-semibold"
            >
              {status === 'success' ? 'Done' : 'Cancel'}
            </button>
            {status !== 'success' && (
              <button
                type="submit"
                disabled={status === 'initiating' || status === 'polling'}
                className="btn-emerald flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {status === 'initiating' || status === 'polling' ? 'Waiting for PIN...' : 'Send STK Push'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
