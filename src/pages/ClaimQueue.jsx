import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { fmt, millis } from '../lib/format.js';
import ClaimReview from '../components/ClaimReview.jsx';

// SC-08: pending claims (oldest first) and approved claims waiting for handoff.
export default function ClaimQueue() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState('pending');
  const [selKey, setSelKey] = useState(null);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'claimStatus'), where('status', 'in', ['Pending', 'Approved']));
    return onSnapshot(q, (s) => { setError(false); setRows(s.docs.map((d) => ({ key: d.id, ...d.data() }))); }, () => setError(true));
  }, []);

  const all = rows ?? [];
  const oldest = (a, b) => millis(a.submittedAt) - millis(b.submittedAt);
  const pending = all.filter((c) => c.status === 'Pending').sort(oldest);
  const handoff = all.filter((c) => c.status === 'Approved' && !c.handoffDate).sort(oldest);
  const list = tab === 'pending' ? pending : handoff;
  const sel = all.find((c) => c.key === selKey);

  if (sel) {
    return (
      <ClaimReview
        key={sel.key}
        row={sel}
        mode={sel.status === 'Pending' ? 'pending' : 'handoff'}
        onBack={() => setSelKey(null)}
        onDone={(m, extra) => { setSelKey(null); setNotice({ text: m + (extra?.text ?? ''), mailto: extra?.mailto }); }}
      />
    );
  }

  const tabBtn = (id, label, n) => (
    <button
      type="button" role="tab" aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={`min-h-[44px] px-3 py-2 text-sm border border-b-0 rounded-t ${tab === id ? 'bg-maroon text-white font-semibold border-red-900' : 'bg-[var(--wc-surface)] text-[var(--wc-ink)] border-[var(--wc-border)] hover:bg-[var(--wc-recessed)]'}`}
    >{label} ({n})</button>
  );

  return (
    <>
      <h1 className="page-title">Claim Queue</h1>
      <p className="page-sub">Review each claim beside its item. Oldest first.</p>
      {notice && (
        <p className="bg-[var(--wc-green-bg)] border border-[var(--wc-green-border)] text-[var(--wc-green-ink)] rounded-xl px-4 py-2.5 mb-3" role="status">
          {notice.text} {notice.mailto && <a className="underline text-[var(--wc-maroon-text)] font-semibold" href={notice.mailto}>Email the student manually</a>}
        </p>
      )}
      {error ? (
        <p className="err">The queue could not be loaded. Check your connection and reload.</p>
      ) : rows === null ? (
        <p className="page-sub">Loading…</p>
      ) : (
        <>
          <div role="tablist" aria-label="Claim queue" className="flex gap-1 border-b border-gray-400 mb-3">
            {tabBtn('pending', 'Pending', pending.length)}
            {tabBtn('handoff', 'Ready for handoff', handoff.length)}
          </div>
          {list.length === 0 ? (
            <p className="page-sub">{tab === 'pending' ? 'No pending claims.' : 'No approved claims are waiting for handoff.'}</p>
          ) : (
            <table className="grid-table">
              <thead><tr><th>Claim ID</th><th>Item</th><th>Student ID number</th><th>Submitted</th><th><span className="sr-only">Action</span></th></tr></thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.key}>
                    <td className="font-mono">{c.claimId}</td>
                    <td>{c.category} · {c.building}, {c.room}</td>
                    <td className="font-mono">{c.studentId}</td>
                    <td>{fmt(c.submittedAt)}</td>
                    <td><button type="button" className="btn !mt-0 !min-h-[36px] !py-1" onClick={() => { setNotice(null); setSelKey(c.key); }}>{tab === 'pending' ? 'Review' : 'Record handoff'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </>
  );
}
