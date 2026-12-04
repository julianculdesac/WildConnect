import { useEffect, useState } from 'react';
import { cancelClaim, lookupClaim } from '../lib/claims.js';
import { fmt } from '../lib/format.js';

const STATUS_BADGE = {
  Approved: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  Pending: 'bg-amber-100 text-amber-900 border-amber-300',
  Rejected: 'bg-red-100 text-red-900 border-red-300',
  Cancelled: 'bg-slate-200 text-slate-800 border-slate-300',
};

// SC-07 as a modal accessible from the top navigation bar.
export default function ClaimLookup({ onClose }) {
  const [visible, setVisible] = useState(false);
  const [claimId, setClaimId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
    const onKey = (e) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function handleClose() {
    setVisible(false);
    setTimeout(onClose, 200);
  }

  async function check(e) {
    e.preventDefault();
    setMsg('');
    setResult(null);
    setConfirming(false);
    setBusy(true);
    try {
      const r = await lookupClaim(claimId, studentId);
      if (r) setResult(r);
      else setMsg('No claim matches these details.');
    } catch {
      setMsg('Could not load the claim. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function doCancel() {
    setBusy(true);
    try {
      await cancelClaim(result);
      setResult({ ...result, status: 'Cancelled' });
      setConfirming(false);
    } catch {
      setMsg('The claim could not be cancelled. It stays Pending.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm transition-opacity duration-200 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="claim-lookup-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className={`bg-[var(--wc-surface)] text-[var(--wc-ink)] rounded-3xl max-w-md w-full border border-[var(--wc-border)] shadow-2xl overflow-hidden transition-all duration-200 ${
          visible ? 'scale-100 translate-y-0 opacity-100' : 'scale-95 translate-y-2 opacity-0'
        }`}
      >
        <div className="px-6 py-5 border-b border-[var(--wc-border)] bg-[var(--wc-recessed)] flex items-center justify-between">
          <div>
            <h2 id="claim-lookup-title" className="text-lg font-extrabold text-[var(--wc-ink)]">
              Check Claim Status
            </h2>
            <p className="text-xs text-[var(--wc-muted)] mt-0.5">
              Enter your claim ID and student ID number to check review progress
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="p-2 rounded-xl text-[var(--wc-muted)] hover:text-[var(--wc-ink)] hover:bg-[var(--wc-hover)] transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={check} className="p-6 space-y-4">
          <div>
            <label htmlFor="lk-claim" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Claim ID
            </label>
            <input
              id="lk-claim"
              className="field font-mono uppercase"
              placeholder="e.g. CL-2026-00001"
              value={claimId}
              onChange={(e) => setClaimId(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="lk-sid" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Student ID number
            </label>
            <input
              id="lk-sid"
              className="field font-mono"
              placeholder="NN-NNNN-NNN"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              required
            />
          </div>

          {msg && (
            <p className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium" role="alert">
              {msg}
            </p>
          )}

          {result && (
            <div className="p-4 rounded-2xl bg-[var(--wc-recessed)] border border-[var(--wc-border)] space-y-2.5 text-xs transition-all">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-[var(--wc-ink)]">{result.claimId}</span>
                <span
                  role="status"
                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_BADGE[result.status] ?? 'bg-slate-100 text-slate-800 border-slate-300'}`}
                >
                  {result.status}
                </span>
              </div>

              <div className="text-[var(--wc-muted)] space-y-1">
                <div>
                  <span className="font-semibold text-[var(--wc-ink)]">Item:</span> {result.category} · {result.building}, {result.room}
                </div>
                {result.submittedAt && (
                  <div>
                    <span className="font-semibold text-[var(--wc-ink)]">Submitted:</span> {fmt(result.submittedAt)}
                  </div>
                )}
                {result.handoffDate && (
                  <div>
                    <span className="font-semibold text-[var(--wc-ink)]">Handed over:</span> {result.handoffDate}
                  </div>
                )}
                {result.status === 'Approved' && !result.handoffDate && (
                  <div className="p-2.5 mt-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
                    <span className="font-semibold">Pickup location:</span>{' '}
                    {result.pickupLocation || 'The Administrator will tell you where.'}
                  </div>
                )}
                {result.adminRemark && (
                  <div>
                    <span className="font-semibold text-[var(--wc-ink)]">Remark:</span> {result.adminRemark}
                  </div>
                )}
              </div>

              {result.status === 'Pending' && (
                <div className="pt-2 border-t border-[var(--wc-border)]">
                  {confirming ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[var(--wc-ink)]">Cancel this claim?</span>
                      <button
                        type="button"
                        onClick={doCancel}
                        disabled={busy}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] disabled:opacity-50 transition-colors"
                      >
                        Yes, cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirming(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--wc-surface)] border border-[var(--wc-border-strong)] text-[var(--wc-ink)] hover:bg-[var(--wc-hover)] transition-colors"
                      >
                        Keep it
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirming(true)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--wc-surface)] border border-[var(--wc-border-strong)] text-[var(--wc-ink)] hover:bg-[var(--wc-hover)] transition-colors"
                    >
                      Cancel claim
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[var(--wc-muted)] hover:bg-[var(--wc-recessed)] transition-colors"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] disabled:opacity-50 transition-colors"
            >
              {busy ? 'Checking…' : 'Check Status'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
