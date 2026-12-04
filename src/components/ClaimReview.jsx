import { useEffect, useState } from 'react';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref } from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import { useAuth } from '../auth/AuthContext.jsx';
import { PICKUP_LOCATIONS } from '../lib/constants.js';
import { todayStr } from '../lib/items.js';
import { fmt } from '../lib/format.js';
import { approveClaim, recordHandoff, rejectClaim } from '../lib/review.js';
import { buildApprovalEmail, mailtoLink, sendApprovalEmail } from '../lib/notify.js';

// One claim beside its item (UC-09), or the handoff form for an approved claim (UC-10).
export default function ClaimReview({ row, mode, onBack, onDone }) {
  const { user, profile } = useAuth();
  const admin = { user, profile };
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [remark, setRemark] = useState('');
  const [location, setLocation] = useState('');
  const [hDate, setHDate] = useState(todayStr());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mailMsg, setMailMsg] = useState('');
  const [mailHref, setMailHref] = useState('');

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const [c, i] = await Promise.all([getDoc(doc(db, 'items', row.itemId, 'claims', row.claimId)), getDoc(doc(db, 'items', row.itemId))]);
        const item = i.exists() ? i.data() : null;
        const owner = item?.postedBy ? await getDoc(doc(db, 'users', item.postedBy)).catch(() => null) : null;
        const urls = await Promise.all((item?.photos ?? []).map((p) => getDownloadURL(ref(storage, p.path)).catch(() => null)));
        if (off) return;
        setData({ claim: c.exists() ? c.data() : null, item, owner: owner?.exists?.() ? owner.data().fullName : '', urls: urls.filter(Boolean) });
        setLocation(item?.claimLocation ?? '');
      } catch {
        if (!off) setLoadError(true);
      }
    })();
    return () => { off = true; };
  }, [row.itemId, row.claimId]);

  async function run(fn, message) {
    setBusy(true);
    setError('');
    try { const extra = await fn(); onDone(message, extra); } catch (e) { setError(e.message || 'Could not save. Nothing was changed.'); setBusy(false); }
  }
  const approve = () => {
    if (!location) { setError('Choose the claim location the student will be told.'); return; }
    run(async () => {
      await approveClaim({ admin, claim: row, item: data.item, remark, pickupLocation: location });
      // The approval is already saved. A failed email never undoes it; the Administrator gets a manual option instead.
      const mail = buildApprovalEmail({ claim: data.claim, item: data.item, pickupLocation: location });
      try {
        await sendApprovalEmail(mail);
        return { text: ` An email was sent to ${mail.to}.` };
      } catch {
        return { text: ' The email could not be sent.', mailto: mailtoLink(mail) };
      }
    }, `Claim ${row.claimId} approved. It is now ready for handoff.`);
  };
  const reject = () => {
    if (!remark.trim()) { setError('Enter a remark to reject a claim.'); return; } // FR-23
    run(() => rejectClaim({ admin, claim: row, remark }), `Claim ${row.claimId} rejected.`);
  };
  async function resend() {
    setMailMsg(''); setMailHref(''); setBusy(true);
    const mail = buildApprovalEmail({ claim, item, pickupLocation: row.pickupLocation });
    try { await sendApprovalEmail(mail); setMailMsg(`Email sent to ${mail.to}.`); } catch { setMailMsg('The email could not be sent.'); setMailHref(mailtoLink(mail)); }
    setBusy(false);
  }
  const handoff = () => {
    if (!hDate || hDate > todayStr()) { setError('Enter a handoff date that is not later than today.'); return; }
    if (!note.trim()) { setError('Enter an ID-check note.'); return; }
    run(() => recordHandoff({ admin, claim: row, handoffDate: hDate, note }), `Item released. Claim ${row.claimId} is complete.`);
  };

  if (loadError) return <><button type="button" className="btn btn-o" onClick={onBack}>← Back to queue</button><p className="err mt-3">The claim could not be loaded. Go back and try again.</p></>;
  if (!data) return <p className="page-sub">Loading…</p>;
  const { claim, item, owner, urls } = data;
  async function clearOrphan() {
    setBusy(true);
    setError('');
    try {
      await updateDoc(doc(db, 'claimStatus', row.key), { status: 'Cancelled' });
      onDone(`Claim ${row.claimId} cleared from queue.`);
    } catch (e) {
      setError(e.message || 'Could not clear entry.');
      setBusy(false);
    }
  }
  if (!claim || !item) return (
    <>
      <button type="button" className="btn btn-o" onClick={onBack}>← Back to queue</button>
      <p className="err mt-3">This claim or its item record is missing.</p>
      {error && <p className="err mt-2" role="alert">{error}</p>}
      <button type="button" className="btn mt-2" onClick={clearOrphan} disabled={busy}>
        {busy ? 'Clearing…' : 'Clear from queue'}
      </button>
    </>
  );
  const blocked = mode === 'pending' && item.status !== 'Available';
  const places = item.claimLocation && !PICKUP_LOCATIONS.includes(item.claimLocation) ? [item.claimLocation, ...PICKUP_LOCATIONS] : PICKUP_LOCATIONS;

  return (
    <>
      <button type="button" className="btn btn-o !mt-0" onClick={onBack}>← Back to queue</button>
      <h2 className="text-lg font-bold mt-3 mb-2">{mode === 'pending' ? 'Review claim' : 'Record handoff'} <span className="font-mono text-base">{row.claimId}</span></h2>
      <div className="flex flex-wrap gap-4">
        <div className="flex-1 min-w-[300px]">
          <h3 className="section-title">Item (Administrator only)</h3>
          <table className="grid-table kv"><tbody>
            <tr><th scope="row">Item ID</th><td className="font-mono">{item.itemId}</td></tr>
            <tr><th scope="row">Category</th><td>{item.category}</td></tr>
            <tr><th scope="row">Found at</th><td>{item.building}, {item.room} on {item.dateFound}</td></tr>
            <tr><th scope="row">Description</th><td>{item.description}</td></tr>
            <tr><th scope="row">Registered by</th><td>{owner || '—'}</td></tr>
            <tr><th scope="row">Photos</th><td>{urls.length ? <div className="flex flex-wrap gap-2">{urls.map((u, n) => <img key={u} src={u} alt={`Item photo ${n + 1}`} className="w-28 h-28 object-cover border border-gray-300" />)}</div> : 'No photos'}</td></tr>
          </tbody></table>
        </div>
        <div className="flex-1 min-w-[300px]">
          <h3 className="section-title">Claim</h3>
          <table className="grid-table kv"><tbody>
            <tr><th scope="row">Claimant</th><td>{claim.claimantName}</td></tr>
            <tr><th scope="row">Student ID number</th><td className="font-mono">{claim.claimantStudentId}</td></tr>
            <tr><th scope="row">Email</th><td>{claim.claimantEmail}</td></tr>
            <tr><th scope="row">Submitted</th><td>{fmt(claim.submittedAt)}</td></tr>
            <tr><th scope="row">Identifying details</th><td>{claim.identifyingDetails}</td></tr>
          </tbody></table>
        </div>
      </div>

      {mode === 'pending' ? (
        <>
          <h3 className="section-title">Decision</h3>
          {blocked && <p className="err" role="alert">This item is {item.status}, so this claim can only be rejected.</p>}
          <table className="grid-table kv"><tbody>
            <tr><th scope="row"><label htmlFor="remark">Remark</label></th><td><textarea id="remark" className="field" rows={2} maxLength={250} value={remark} onChange={(e) => setRemark(e.target.value)} /></td><td className="text-xs text-[var(--wc-muted)]">Required to reject</td></tr>
            <tr><th scope="row"><label htmlFor="loc">Claim location</label></th><td><select id="loc" className="field" value={location} onChange={(e) => setLocation(e.target.value)}><option value="">Select…</option>{places.map((p) => <option key={p}>{p}</option>)}</select></td><td className="text-xs text-[var(--wc-muted)]">Shown to the student on approval</td></tr>
          </tbody></table>
          {error && <p className="err" role="alert">{error}</p>}
          <button type="button" className="btn" onClick={approve} disabled={busy || blocked}>Approve</button>
          <button type="button" className="btn btn-o" onClick={reject} disabled={busy}>Reject</button>
          <p className="text-xs text-[var(--wc-muted)] mt-2">Approving rejects every other pending claim on this item.</p>
        </>
      ) : (
        <>
          <h3 className="section-title">Handoff</h3>
          <p className="page-sub">Check the claimant&#8217;s ID against the name and student ID number above. If it does not match, do not hand the item over: leave this open.</p>
          <table className="grid-table kv"><tbody>
            <tr><th scope="row">Claim location</th><td>{row.pickupLocation || '—'}</td><td /></tr>
            <tr><th scope="row"><label htmlFor="hd">Handoff date</label></th><td><input id="hd" type="date" className="field" max={todayStr()} value={hDate} onChange={(e) => setHDate(e.target.value)} /></td><td className="text-xs text-[var(--wc-muted)]">Not later than today</td></tr>
            <tr><th scope="row"><label htmlFor="hn">ID-check note</label></th><td><textarea id="hn" className="field" rows={2} maxLength={250} value={note} onChange={(e) => setNote(e.target.value)} /></td><td className="text-xs text-[var(--wc-muted)]">Required, e.g. which ID was shown</td></tr>
          </tbody></table>
          {error && <p className="err" role="alert">{error}</p>}
          <button type="button" className="btn" onClick={handoff} disabled={busy}>Record handoff</button>
          <button type="button" className="btn btn-o" onClick={resend} disabled={busy}>Send approval email again</button>
          {mailMsg && <p className="text-xs mt-2" role="status">{mailMsg} {mailHref && <a className="underline text-[var(--wc-maroon-text)]" href={mailHref}>Email the student manually</a>}</p>}
        </>
      )}
    </>
  );
}
