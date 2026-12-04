import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { submitClaim, validateClaim } from '../lib/claims.js';

// SC-06 as a pop-up on the Front Page. Mounted only while an item is being claimed.
export default function ClaimDialog({ item, onClose }) {
  const { user } = useAuth();
  const ref = useRef(null);
  const [v, setV] = useState({ name: '', studentId: '', email: '', details: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState('');
  const [claimId, setClaimId] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));
  const close = () => ref.current?.close();

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const found = validateClaim(v);
    setErrors(found);
    setServerError('');
    if (Object.keys(found).length) return;
    if (!user) {
      setServerError('Still connecting. Try again in a moment.');
      return;
    }
    setBusy(true);
    try {
      setClaimId(await submitClaim({ user, item, values: v }));
    } catch (err) {
      setServerError(
        err.code === 'permission-denied'
          ? 'This student ID number already has a pending claim on this item, or the item is no longer available.'
          : 'The claim could not be saved. Your entries are kept; try again.'
      );
    } finally {
      setBusy(false);
    }
  }

  function copyClaimId() {
    navigator.clipboard?.writeText(claimId);
    setToast(`Copied ${claimId} to clipboard`);
    setTimeout(() => setToast(''), 2800);
  }

  const field = (id, label, input) => (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
        {label}
      </label>
      {input}
      {errors[id] && (
        <p className="err text-xs mt-1" role="alert">
          {errors[id]}
        </p>
      )}
    </div>
  );

  return (
    <>
      <dialog
        ref={ref}
        onClose={onClose}
        className="bg-transparent p-4 w-full max-w-md backdrop:bg-slate-900/50 backdrop:backdrop-blur-sm transition-all duration-200"
      >
        <div className="bg-[var(--wc-surface)] text-[var(--wc-ink)] rounded-3xl w-full border border-[var(--wc-border)] shadow-2xl overflow-hidden">
          <div className="px-6 py-5 border-b border-[var(--wc-border)] bg-[var(--wc-recessed)] flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-[var(--wc-ink)]">
                {claimId ? 'Claim Request Logged' : 'Verify Ownership & Submit Claim'}
              </h2>
              <p className="text-xs text-[var(--wc-muted)] mt-0.5 font-mono">Reference #{item.itemId}</p>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close modal"
              className="p-2 rounded-xl text-[var(--wc-muted)] hover:text-[var(--wc-ink)] hover:bg-[var(--wc-hover)] transition-colors"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {claimId ? (
            <div className="p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 border border-emerald-300 text-emerald-700 mx-auto flex items-center justify-center">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-[var(--wc-ink)]">Claim submitted</h3>
                <p className="text-xs text-[var(--wc-muted)] mt-1">
                  Keep your claim ID and student ID number. You need both to check the result.
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[var(--wc-recessed)] border border-[var(--wc-border)] flex items-center justify-between gap-2">
                <span className="font-mono font-bold text-base text-[var(--wc-maroon-text)]" role="status">
                  {claimId}
                </span>
                <button
                  type="button"
                  onClick={copyClaimId}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--wc-surface)] border border-[var(--wc-border-strong)] text-[var(--wc-ink)] hover:bg-[var(--wc-hover)] transition-colors"
                >
                  Copy ID
                </button>
              </div>
              <button
                type="button"
                onClick={close}
                className="w-full py-2.5 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] transition-colors"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="p-6 space-y-4">
              <div className="p-3.5 rounded-2xl bg-[var(--wc-maroon-tint)] border border-[#7A1C2A]/20">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--wc-maroon-text)]">Anonymized Logged Record</span>
                  <span className="font-mono text-xs font-bold text-[var(--wc-maroon-text)]">#{item.itemId}</span>
                </div>
                <div className="text-sm font-bold text-[var(--wc-ink)] mt-1">Category: {item.category}</div>
                <div className="text-xs text-[var(--wc-muted)] mt-0.5">
                  {item.building}, {item.room} · Found {item.dateFound}
                </div>
              </div>

              {field(
                'name',
                'Full name',
                <input id="name" className="field" placeholder="e.g. Alex Rivera" value={v.name} onChange={set('name')} maxLength={100} />
              )}
              {field(
                'studentId',
                'Student ID number',
                <input id="studentId" className="field font-mono" placeholder="NN-NNNN-NNN" value={v.studentId} onChange={set('studentId')} />
              )}
              {field(
                'email',
                'Contact email',
                <input id="email" type="email" className="field" placeholder="e.g. alex@campus.edu" value={v.email} onChange={set('email')} />
              )}
              {field(
                'details',
                'Describe Your Item (Brand, Color, Contents & Unique Marks)',
                <textarea
                  id="details"
                  className="field"
                  rows={3}
                  maxLength={500}
                  placeholder="Because item details are hidden for security, specify brand, color, contents, or distinguishing marks..."
                  value={v.details}
                  onChange={set('details')}
                />
              )}

              {serverError && (
                <p className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium" role="alert">
                  {serverError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={close}
                  disabled={busy}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[var(--wc-muted)] hover:bg-[var(--wc-recessed)] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] disabled:opacity-50 transition-colors shadow-sm"
                >
                  {busy ? 'Submitting…' : 'Submit Claim'}
                </button>
              </div>
            </form>
          )}
        </div>
      </dialog>

      {toast && (
        <div className="fixed bottom-5 right-5 z-[60] flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#1E2430] text-white text-xs sm:text-sm font-medium shadow-xl transition-all">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>{toast}</span>
        </div>
      )}
    </>
  );
}
