import { useState } from 'react';
import { cancelClaim, lookupClaim } from '../lib/claims.js';

const fmt = (ts) => (ts?.toDate ? ts.toDate().toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' }) : '');

// SC-07 as an inline panel on the Front Page.
export default function ClaimLookup() {
  const [claimId, setClaimId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function check(e) {
    e.preventDefault();
    setMsg(''); setResult(null); setConfirming(false); setBusy(true);
    try {
      const r = await lookupClaim(claimId, studentId);
      if (r) setResult(r); else setMsg('No claim matches these details.');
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
    <section aria-label="Check claim status" className="bg-white border border-gray-300 rounded p-4 mb-4">
      <form onSubmit={check} className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[180px]">
          <label htmlFor="lk-claim" className="block text-xs font-semibold mb-1">Claim ID</label>
          <input id="lk-claim" className="field" placeholder="CL-YYYY-NNNNN" value={claimId} onChange={(e) => setClaimId(e.target.value)} required />
        </div>
        <div className="flex-1 min-w-[180px]">
          <label htmlFor="lk-sid" className="block text-xs font-semibold mb-1">Student ID number</label>
          <input id="lk-sid" className="field" placeholder="NN-NNNN-NNN" value={studentId} onChange={(e) => setStudentId(e.target.value)} required />
        </div>
        <button type="submit" className="btn !mt-0" disabled={busy}>Check status</button>
      </form>
      {msg && <p className="err mt-3" role="alert">{msg}</p>}
      {result && (
        <table className="grid-table kv mt-3">
          <tbody>
            <tr><th scope="row">Claim</th><td className="font-mono">{result.claimId}</td></tr>
            <tr><th scope="row">Item</th><td>{result.category} · {result.building}, {result.room}</td></tr>
            <tr><th scope="row">Status</th><td role="status"><span className="badge">{result.status}</span></td></tr>
            <tr><th scope="row">Submitted</th><td>{fmt(result.submittedAt)}</td></tr>
            {result.handoffDate && <tr><th scope="row">Item handed over</th><td>{result.handoffDate}</td></tr>}
            {result.status === 'Approved' && !result.handoffDate && <tr><th scope="row">Collect your item at</th><td className="font-semibold">{result.pickupLocation || 'The Administrator will tell you where.'}</td></tr>}
            {result.adminRemark && <tr><th scope="row">Administrator remark</th><td>{result.adminRemark}</td></tr>}
            {result.status === 'Pending' && (
              <tr><th scope="row">Action</th><td>
                {confirming ? (
                  <>Cancel this claim? <button type="button" className="btn !mt-0 !min-h-[36px]" onClick={doCancel} disabled={busy}>Yes, cancel</button><button type="button" className="btn btn-o !mt-0 !min-h-[36px]" onClick={() => setConfirming(false)}>Keep it</button></>
                ) : (
                  <button type="button" className="btn btn-o !mt-0 !min-h-[36px]" onClick={() => setConfirming(true)}>Cancel claim</button>
                )}
              </td></tr>
            )}
          </tbody>
        </table>
      )}
    </section>
  );
}
