import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, onSnapshot, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../auth/AuthContext.jsx';
import { BUILDINGS, CATEGORIES, PICKUP_LOCATIONS } from '../lib/constants.js';
import { todayStr } from '../lib/items.js';

const STATUS_OPTS = ['All', 'Available', 'Released', 'Closed'];
const STATUS_BADGE = {
  Available: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  Released: 'bg-slate-200 text-slate-800 border-slate-300',
  Closed: 'bg-amber-100 text-amber-900 border-amber-300',
};

// Remodeled SC-04 (My Items) & SC-09 (Item Management)
export default function ItemsPage({ scope = 'all' }) {
  const { user, role } = useAuth();
  const isMine = scope === 'mine';
  const [items, setItems] = useState(null);
  const [pendingMap, setPendingMap] = useState({});
  const [error, setError] = useState(false);
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [withdrawing, setWithdrawing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [formErr, setFormErr] = useState('');

  useEffect(() => {
    if (!user) return undefined;
    const q = isMine
      ? query(collection(db, 'items'), where('postedBy', '==', user.uid))
      : collection(db, 'items');
    return onSnapshot(
      q,
      (snap) => {
        setError(false);
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (b.dateFound ?? '').localeCompare(a.dateFound ?? ''));
        setItems(list);
      },
      () => setError(true)
    );
  }, [user, isMine]);

  useEffect(() => {
    if (role !== 'Administrator') return undefined;
    const q = query(collection(db, 'claimStatus'), where('status', '==', 'Pending'));
    return onSnapshot(q, (snap) => {
      const counts = {};
      snap.docs.forEach((d) => {
        const itemId = d.data().itemId;
        counts[itemId] = (counts[itemId] ?? 0) + 1;
      });
      setPendingMap(counts);
    });
  }, [role]);

  const all = items ?? [];
  const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = all.filter((item) => {
    if (statusFilter !== 'All' && item.status !== statusFilter) return false;
    if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
    if (tokens.length > 0) {
      const hay = `${item.itemId} ${item.category} ${item.building} ${item.room} ${item.dateFound} ${item.status}`.toLowerCase();
      if (!tokens.every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  function openEdit(item) {
    setFormErr('');
    setEditing({
      itemId: item.itemId,
      category: item.category ?? '',
      description: item.description ?? '',
      building: item.building ?? '',
      room: item.room ?? '',
      dateFound: item.dateFound ?? todayStr(),
      claimLocation: item.claimLocation ?? '',
    });
  }

  async function saveEdit(e) {
    e.preventDefault();
    if (!editing || busy) return;
    if (!editing.description.trim() || !editing.room.trim()) {
      setFormErr('Description and room are required.');
      return;
    }
    if (!editing.dateFound || editing.dateFound > todayStr()) {
      setFormErr('Date found cannot be later than today.');
      return;
    }
    setBusy(true);
    setFormErr('');
    try {
      const batch = writeBatch(db);
      const room = editing.room.trim();
      batch.update(doc(db, 'items', editing.itemId), {
        category: editing.category,
        description: editing.description.trim(),
        building: editing.building,
        room,
        dateFound: editing.dateFound,
        claimLocation: editing.claimLocation,
      });
      batch.update(doc(db, 'publicItems', editing.itemId), {
        category: editing.category,
        building: editing.building,
        room,
        dateFound: editing.dateFound,
      });
      batch.set(doc(collection(db, 'activityLog')), {
        actorId: user.uid,
        actorRole: role,
        action: 'Edit',
        targetType: 'Item',
        targetId: editing.itemId,
        timestamp: serverTimestamp(),
        details: '',
      });
      await batch.commit();
      setNotice(`Item ${editing.itemId} updated.`);
      setEditing(null);
    } catch (err) {
      setFormErr(err.message || 'Could not update item.');
    } finally {
      setBusy(false);
    }
  }

  async function confirmWithdraw() {
    if (!withdrawing || busy) return;
    setBusy(true);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'items', withdrawing.itemId), { status: 'Closed' });
      batch.update(doc(db, 'publicItems', withdrawing.itemId), { status: 'Closed' });
      batch.set(doc(collection(db, 'activityLog')), {
        actorId: user.uid,
        actorRole: role,
        action: 'Withdraw',
        targetType: 'Item',
        targetId: withdrawing.itemId,
        timestamp: serverTimestamp(),
        details: 'Closed by staff',
      });
      await batch.commit();
      setNotice(`Item ${withdrawing.itemId} withdrawn from public notices.`);
      setWithdrawing(null);
    } catch (err) {
      setNotice(err.message || 'Could not withdraw item.');
      setWithdrawing(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] shadow-sm p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">{isMine ? 'My Items' : 'Item Management'}</h1>
          <p className="page-sub !mb-0">
            Edit or withdraw items only while Available and with no pending claims.
          </p>
        </div>

        <Link
          to="/register"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] transition-colors shadow-sm shrink-0"
        >
          <span>+ Register Found Item</span>
        </Link>
      </section>

      {notice && (
        <div
          className="bg-[var(--wc-green-bg)] border border-[var(--wc-green-border)] text-[var(--wc-green-ink)] rounded-2xl px-4 py-3 text-sm font-medium flex items-center justify-between"
          role="status"
        >
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-xs underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <section className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-5 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div className="sm:col-span-2">
            <label htmlFor="items-search" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Search
            </label>
            <input
              id="items-search"
              type="search"
              className="field"
              placeholder="Search by Item ID, building, room, or date…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="items-status" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Status
            </label>
            <select
              id="items-status"
              className="field"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {STATUS_OPTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="items-cat" className="block text-xs font-semibold text-[var(--wc-ink)] mb-1">
              Category
            </label>
            <select
              id="items-cat"
              className="field"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="All">All</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Table Card */}
      {error ? (
        <div className="bg-[var(--wc-surface)] rounded-3xl border border-red-300 p-6">
          <p className="err">Could not load items. Check your connection and reload.</p>
        </div>
      ) : items === null ? (
        <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-8 text-center text-[var(--wc-muted)]">
          Loading items…
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-10 text-center">
          <h2 className="text-base font-bold text-[var(--wc-ink)]">No matching items</h2>
          <p className="text-sm text-[var(--wc-muted)] mt-1">Try adjusting your status, category, or search filter.</p>
        </div>
      ) : (
        <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="grid-table !mb-0 !border-0 !rounded-none">
              <thead>
                <tr>
                  <th>Item ID</th>
                  <th>Category</th>
                  <th>Building</th>
                  <th>Room</th>
                  <th>Date found</th>
                  <th>Status</th>
                  {role === 'Administrator' && <th>Pending claims</th>}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const pendingCount = pendingMap[item.itemId] ?? 0;
                  const canEdit = item.status === 'Available';
                  const canWithdraw = item.status === 'Available' && pendingCount === 0;
                  return (
                    <tr key={item.itemId}>
                      <td className="font-mono font-semibold text-xs">{item.itemId}</td>
                      <td>{item.category}</td>
                      <td>{item.building}</td>
                      <td>{item.room}</td>
                      <td>{item.dateFound}</td>
                      <td>
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            STATUS_BADGE[item.status] ?? 'bg-slate-100 text-slate-800 border-slate-300'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      {role === 'Administrator' && (
                        <td className="font-semibold">{pendingCount}</td>
                      )}
                      <td>
                        <div className="flex flex-wrap gap-2">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--wc-recessed)] border border-[var(--wc-border-strong)] text-[var(--wc-ink)] hover:bg-[var(--wc-hover)] transition-colors"
                            >
                              Edit
                            </button>
                          )}
                          {canWithdraw && (
                            <button
                              type="button"
                              onClick={() => setWithdrawing(item)}
                              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] transition-colors"
                            >
                              Withdraw
                            </button>
                          )}
                          {!canEdit && !canWithdraw && (
                            <span className="text-xs text-[var(--wc-muted)]">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[var(--wc-surface)] text-[var(--wc-ink)] rounded-3xl max-w-md w-full border border-[var(--wc-border)] shadow-2xl overflow-hidden">
            <div className="px-6 py-5 border-b border-[var(--wc-border)] bg-[var(--wc-recessed)] flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold">Edit Item</h2>
                <p className="text-xs text-[var(--wc-muted)] font-mono mt-0.5">{editing.itemId}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-2 rounded-xl text-[var(--wc-muted)] hover:bg-[var(--wc-hover)]"
              >
                ✕
              </button>
            </div>
            <form onSubmit={saveEdit} className="p-6 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  className="field"
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Building</label>
                  <select
                    className="field"
                    value={editing.building}
                    onChange={(e) => setEditing({ ...editing, building: e.target.value })}
                  >
                    {BUILDINGS.map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Room</label>
                  <input
                    className="field"
                    maxLength={20}
                    value={editing.room}
                    onChange={(e) => setEditing({ ...editing, room: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Date found</label>
                  <input
                    type="date"
                    className="field"
                    max={todayStr()}
                    value={editing.dateFound}
                    onChange={(e) => setEditing({ ...editing, dateFound: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Claim location</label>
                  <select
                    className="field"
                    value={editing.claimLocation}
                    onChange={(e) => setEditing({ ...editing, claimLocation: e.target.value })}
                  >
                    {PICKUP_LOCATIONS.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description (private)</label>
                <textarea
                  rows={3}
                  maxLength={500}
                  className="field"
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                />
              </div>
              {formErr && <p className="err text-xs" role="alert">{formErr}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2.5 rounded-xl text-sm font-semibold text-[var(--wc-muted)] hover:bg-[var(--wc-recessed)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] disabled:opacity-50"
                >
                  {busy ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Withdraw Confirmation Modal */}
      {withdrawing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[var(--wc-surface)] text-[var(--wc-ink)] rounded-3xl max-w-sm w-full border border-[var(--wc-border)] shadow-2xl p-6 space-y-4">
            <h2 className="text-lg font-extrabold">Withdraw {withdrawing.itemId}?</h2>
            <p className="text-xs text-[var(--wc-muted)]">
              This marks the item as <strong>Closed</strong> and removes it from the public front page.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWithdrawing(null)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-[var(--wc-muted)] hover:bg-[var(--wc-recessed)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmWithdraw}
                disabled={busy}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] disabled:opacity-50"
              >
                {busy ? 'Withdrawing…' : 'Withdraw'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
