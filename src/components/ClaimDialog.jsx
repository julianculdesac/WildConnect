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

  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));
  const close = () => ref.current?.close();

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const found = validateClaim(v);
    setErrors(found);
    setServerError('');
    if (Object.keys(found).length) return;
    if (!user) { setServerError('Still connecting. Try again in a moment.'); return; }
    setBusy(true);
    try {
      setClaimId(await submitClaim({ user, item, values: v }));
    } catch (err) {
      setServerError(err.code === 'permission-denied'
        ? 'This student ID number already has a pending claim on this item, or the item is no longer available.'
        : 'The claim could not be saved. Your entries are kept; try again.');
    } finally {
      setBusy(false);
    }
  }

  const field = (id, label, input) => (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold mt-3 mb-1">{label}</label>
      {input}
      {errors[id] && <p className="err text-xs mt-1" role="alert">{errors[id]}</p>}
    </div>
  );

  return (
    <dialog ref={ref} onClose={onClose} className="rounded-lg p-0 w-[min(32rem,92vw)] backdrop:bg-black/40">
      <div className="p-5">
        {claimId ? (
          <>
            <h2 className="text-lg font-bold">Claim submitted</h2>
            <p className="page-sub mt-1">Keep your claim ID and student ID number. You need both to check the result.</p>
            <p className="font-mono text-xl my-3" role="status">{claimId}</p>
            <button type="button" className="btn btn-o" onClick={() => navigator.clipboard?.writeText(claimId)}>Copy claim ID</button>
            <button type="button" className="btn" onClick={close}>Done</button>
          </>
        ) : (
          <form onSubmit={submit} noValidate>
            <h2 className="text-lg font-bold">Claim this item</h2>
            <p className="page-sub mt-1">{item.category} · {item.building}, {item.room} · found {item.dateFound}. No account needed.</p>
            {field('name', 'Full name', <input id="name" className="field" value={v.name} onChange={set('name')} maxLength={100} />)}
            {field('studentId', 'Student ID number', <input id="studentId" className="field" placeholder="NN-NNNN-NNN" value={v.studentId} onChange={set('studentId')} />)}
            {field('email', 'Contact email', <input id="email" type="email" className="field" value={v.email} onChange={set('email')} />)}
            {field('details', 'Details only the owner would know', <textarea id="details" className="field" rows={3} maxLength={500} placeholder="Description, marks, where and when lost" value={v.details} onChange={set('details')} />)}
            {serverError && <p className="err mt-2" role="alert">{serverError}</p>}
            <button type="submit" className="btn" disabled={busy}>{busy ? 'Submitting…' : 'Submit claim'}</button>
            <button type="button" className="btn btn-o" onClick={close} disabled={busy}>Cancel</button>
          </form>
        )}
      </div>
    </dialog>
  );
}
