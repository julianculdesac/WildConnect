import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { fmt, millis } from '../lib/format.js';

const ROLES = ['Any', 'Administrator', 'Faculty', 'Student'];
const ACTIONS = [
  'Any',
  'Register',
  'Claim',
  'Cancel',
  'Decide',
  'Handoff',
  'Edit',
  'Withdraw',
  'CreateFaculty',
  'EnableFaculty',
  'DisableFaculty',
];

const ROLE_BADGE = {
  Administrator: 'bg-[var(--wc-maroon-tint)] text-[var(--wc-maroon-text)] border-[#7A1C2A]/25',
  Faculty: 'bg-sky-100 text-sky-900 border-sky-300',
  Student: 'bg-[var(--wc-recessed)] text-[var(--wc-ink)] border-[var(--wc-border)]',
};

// Remodeled Audit Log (SC-10 / SC-11 prototype): Read-only, filterable, with Item History viewer.
export default function AuditLog() {
  const [entries, setEntries] = useState(null);
  const [usersMap, setUsersMap] = useState({});
  const [claimLinks, setClaimLinks] = useState({ claimToItem: {}, itemToClaims: {} });
  const [error, setError] = useState(false);

  // Filter inputs
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [actorRole, setActorRole] = useState('Any');
  const [actionFilter, setActionFilter] = useState('Any');
  const [recordQuery, setRecordQuery] = useState('');

  // Applied filters
  const [applied, setApplied] = useState({
    fromDate: '',
    toDate: '',
    actorRole: 'Any',
    actionFilter: 'Any',
    recordQuery: '',
  });

  // Item History modal
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyItemId, setHistoryItemId] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'activityLog'), orderBy('timestamp', 'desc'));
    return onSnapshot(
      q,
      (snap) => {
        setError(false);
        setEntries(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      () => setError(true)
    );
  }, []);

  useEffect(() => {
    return onSnapshot(collection(db, 'users'), (snap) => {
      const m = {};
      snap.docs.forEach((d) => {
        m[d.id] = d.data().fullName || d.data().email || d.id;
      });
      setUsersMap(m);
    });
  }, []);

  // Build lookup maps between itemId and claimId so searching an Item ID also returns its claim lifecycle logs (FR-31, FR-32, AC-19).
  useEffect(() => {
    return onSnapshot(collection(db, 'claimStatus'), (snap) => {
      const claimToItem = {};
      const itemToClaims = {};
      snap.docs.forEach((d) => {
        const { claimId, itemId } = d.data();
        if (claimId && itemId) {
          const cKey = String(claimId).toUpperCase();
          const iKey = String(itemId).toUpperCase();
          claimToItem[cKey] = iKey;
          if (!itemToClaims[iKey]) itemToClaims[iKey] = new Set();
          itemToClaims[iKey].add(cKey);
        }
      });
      setClaimLinks({ claimToItem, itemToClaims });
    });
  }, []);

  function applyFilters(e) {
    e.preventDefault();
    setApplied({ fromDate, toDate, actorRole, actionFilter, recordQuery });
  }

  function resetFilters() {
    setFromDate('');
    setToDate('');
    setActorRole('Any');
    setActionFilter('Any');
    setRecordQuery('');
    setApplied({ fromDate: '', toDate: '', actorRole: 'Any', actionFilter: 'Any', recordQuery: '' });
  }

  const all = entries ?? [];
  const filtered = all.filter((entry) => {
    if (applied.actorRole !== 'Any' && entry.actorRole !== applied.actorRole) return false;
    if (applied.actionFilter !== 'Any' && entry.action !== applied.actionFilter) return false;
    if (applied.recordQuery.trim()) {
      const q = applied.recordQuery.trim().toLowerCase();
      const targetUpper = (entry.targetId ?? '').toUpperCase();
      const linkedItemId = claimLinks.claimToItem[targetUpper] ?? '';
      const linkedClaimIds = claimLinks.itemToClaims[targetUpper]
        ? Array.from(claimLinks.itemToClaims[targetUpper]).join(' ')
        : '';
      const hay = `${entry.targetId ?? ''} ${linkedItemId} ${linkedClaimIds} ${entry.details ?? ''} ${entry.actorId ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    const ms = millis(entry.timestamp);
    if (applied.fromDate && ms) {
      const start = new Date(`${applied.fromDate}T00:00:00+08:00`).getTime();
      if (ms < start) return false;
    }
    if (applied.toDate && ms) {
      const end = new Date(`${applied.toDate}T23:59:59+08:00`).getTime();
      if (ms > end) return false;
    }
    return true;
  });

  const historyTarget = historyItemId.trim().toUpperCase();
  const resolvedHistoryItem = claimLinks.claimToItem[historyTarget] || historyTarget;
  const relatedHistoryClaims = claimLinks.itemToClaims[resolvedHistoryItem] ?? new Set();

  const historyRows = historyTarget
    ? all
        .filter((e) => {
          const targetUpper = (e.targetId ?? '').toUpperCase();
          const detailsUpper = (e.details ?? '').toUpperCase();
          const linkedItem = claimLinks.claimToItem[targetUpper] ?? '';
          if (
            targetUpper === resolvedHistoryItem ||
            linkedItem === resolvedHistoryItem ||
            relatedHistoryClaims.has(targetUpper)
          ) {
            return true;
          }
          return targetUpper.includes(historyTarget) || detailsUpper.includes(historyTarget);
        })
        .slice()
        .reverse()
    : [];

  function openHistoryFor(id = '') {
    setHistoryItemId(id);
    setHistoryOpen(true);
  }

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] shadow-sm p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Audit Log</h1>
          <p className="page-sub !mb-0">Read-only. Entries cannot be edited or deleted.</p>
        </div>

        <button
          type="button"
          onClick={() => openHistoryFor('')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[var(--wc-recessed)] border border-[var(--wc-border-strong)] text-[var(--wc-ink)] hover:bg-[var(--wc-hover)] transition-colors shrink-0"
        >
          <svg className="w-4 h-4 text-[var(--wc-maroon-text)]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>View Item History</span>
        </button>
      </section>

      {/* Filter Bar */}
      <section className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-5 shadow-sm">
        <form onSubmit={applyFilters} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label htmlFor="log-from" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              From
            </label>
            <input
              id="log-from"
              type="date"
              className="field"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="log-to" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              To
            </label>
            <input
              id="log-to"
              type="date"
              className="field"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="log-actor" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Actor
            </label>
            <select
              id="log-actor"
              className="field"
              value={actorRole}
              onChange={(e) => setActorRole(e.target.value)}
            >
              {ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="log-action" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Action
            </label>
            <select
              id="log-action"
              className="field"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              {ACTIONS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="log-record" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Item / Record ID
            </label>
            <input
              id="log-record"
              type="text"
              className="field font-mono"
              placeholder="e.g. IT-2026-00001"
              value={recordQuery}
              onChange={(e) => setRecordQuery(e.target.value)}
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] transition-colors shadow-sm"
            >
              Apply
            </button>
            {(applied.fromDate || applied.toDate || applied.actorRole !== 'Any' || applied.actionFilter !== 'Any' || applied.recordQuery) && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-2.5 rounded-xl text-xs font-semibold bg-[var(--wc-recessed)] border border-[var(--wc-border-strong)] text-[var(--wc-ink)] hover:bg-[var(--wc-hover)]"
              >
                Reset
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Audit Table */}
      {error ? (
        <div className="bg-[var(--wc-surface)] rounded-3xl border border-red-300 p-6">
          <p className="err">Could not load the audit log. Check your connection and reload.</p>
        </div>
      ) : entries === null ? (
        <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-8 text-center text-[var(--wc-muted)]">
          Loading audit log…
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-10 text-center">
          <h2 className="text-base font-bold text-[var(--wc-ink)]">No matching log entries</h2>
          <p className="text-sm text-[var(--wc-muted)] mt-1">Adjust your date range, actor, action, or record ID filters.</p>
        </div>
      ) : (
        <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="grid-table !mb-0 !border-0 !rounded-none">
              <thead>
                <tr>
                  <th>Time (PST)</th>
                  <th>Actor</th>
                  <th>Role</th>
                  <th>Action</th>
                  <th>Record</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => {
                  const actorLabel = usersMap[entry.actorId] || entry.actorId || '—';
                  const linkedItemId = entry.targetId
                    ? claimLinks.claimToItem[entry.targetId.toUpperCase()]
                    : '';
                  return (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap text-xs">{fmt(entry.timestamp) || 'Pending…'}</td>
                      <td className="font-medium">{actorLabel}</td>
                      <td>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            ROLE_BADGE[entry.actorRole] ?? 'bg-[var(--wc-recessed)] text-[var(--wc-ink)] border-[var(--wc-border)]'
                          }`}
                        >
                          {entry.actorRole}
                        </span>
                      </td>
                      <td className="font-semibold">{entry.action}</td>
                      <td>
                        {entry.targetId ? (
                          <div className="inline-flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openHistoryFor(entry.targetId)}
                              className="font-mono text-xs font-semibold text-[var(--wc-maroon-text)] hover:underline"
                              title="View history for this record"
                            >
                              {entry.targetId}
                            </button>
                            {linkedItemId && (
                              <button
                                type="button"
                                onClick={() => openHistoryFor(linkedItemId)}
                                className="font-mono text-[11px] px-1.5 py-0.5 rounded-md bg-[var(--wc-recessed)] border border-[var(--wc-border)] text-[var(--wc-muted)] hover:text-[var(--wc-ink)]"
                                title={`View full history for item ${linkedItemId}`}
                              >
                                ({linkedItemId})
                              </button>
                            )}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="text-xs text-[var(--wc-muted)]">{entry.details || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* View Item History Modal */}
      {historyOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHistoryOpen(false);
          }}
        >
          <div className="bg-[var(--wc-surface)] text-[var(--wc-ink)] rounded-3xl max-w-lg w-full border border-[var(--wc-border)] shadow-2xl overflow-hidden">
            <div className="px-6 py-5 border-b border-[var(--wc-border)] bg-[var(--wc-recessed)] flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold">Item History</h2>
                <p className="text-xs text-[var(--wc-muted)] mt-0.5">Chronological audit trail for a record ID</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="p-2 rounded-xl text-[var(--wc-muted)] hover:bg-[var(--wc-hover)]"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label htmlFor="history-id" className="block text-xs font-semibold mb-1">
                  Item or Claim ID
                </label>
                <input
                  id="history-id"
                  type="text"
                  className="field font-mono uppercase"
                  placeholder="e.g. IT-2026-00001 or CL-2026-00001"
                  value={historyItemId}
                  onChange={(e) => setHistoryItemId(e.target.value)}
                />
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2.5">
                {!historyTarget ? (
                  <p className="text-xs text-[var(--wc-muted)]">Enter an Item ID or Claim ID above to view its timeline.</p>
                ) : historyRows.length === 0 ? (
                  <p className="text-xs text-[var(--wc-muted)]">No audit entries found for {historyTarget}.</p>
                ) : (
                  historyRows.map((h) => {
                    const hLinkedItem = h.targetId
                      ? claimLinks.claimToItem[h.targetId.toUpperCase()]
                      : '';
                    const recordLabel = hLinkedItem ? `${h.targetId} (${hLinkedItem})` : h.targetId;
                    return (
                      <div
                        key={h.id}
                        className="p-3 rounded-2xl bg-[var(--wc-recessed)] border border-[var(--wc-border)] text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-[var(--wc-ink)]">{h.action}</span>
                            {h.targetId && (
                              <span className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-[var(--wc-surface)] border border-[var(--wc-border)] text-[var(--wc-maroon-text)] font-semibold">
                                {recordLabel}
                              </span>
                            )}
                          </div>
                          <span className="text-[var(--wc-muted)] shrink-0">{fmt(h.timestamp)}</span>
                        </div>
                        <div className="text-[var(--wc-muted)]">
                          {usersMap[h.actorId] || h.actorId} ({h.actorRole})
                          {h.details ? ` · ${h.details}` : ''}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}