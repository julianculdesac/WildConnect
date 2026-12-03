import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CATEGORIES } from '../lib/constants';
import { useAuth } from '../auth/AuthContext.jsx';
import ClaimDialog from '../components/ClaimDialog.jsx';
import ClaimLookup from '../components/ClaimLookup.jsx';

const TABS = ['All', ...CATEGORIES];
const STAFF = {
  Faculty: [['/register', 'Register Found Item'], ['/my-items', 'My Items']],
  Administrator: [['/claims', 'Claim Queue'], ['/register', 'Register Found Item'], ['/items', 'Item Management'], ['/faculty', 'Faculty Accounts'], ['/log', 'Audit Log'], ['/reports', 'Reports']],
};

// The one screen: browse notices, search, claim an item, and check a claim. Search and claim details open only when needed.
export default function FrontPage() {
  const { role } = useAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('All');
  const [text, setText] = useState('');
  const [showLookup, setShowLookup] = useState(false);
  const [claimItem, setClaimItem] = useState(null);

  useEffect(() => {
    const q = query(collection(db, 'publicItems'), where('status', '==', 'Available'));
    return onSnapshot(q, (snap) => { setError(false); setItems(snap.docs.map((d) => d.data())); }, () => setError(true));
  }, [attempt]);

  const all = items ?? [];
  const counts = { All: all.length };
  all.forEach((i) => { counts[i.category] = (counts[i.category] ?? 0) + 1; });

  // Keyword search over category, building, room and date found only (FR-13). Descriptions are never public.
  const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
  const searching = tokens.length > 0;
  const shown = all
    .filter((i) => (tab === 'All' || i.category === tab))
    .filter((i) => !searching || tokens.every((t) => `${i.category} ${i.building} ${i.room} ${i.dateFound}`.toLowerCase().includes(t)))
    .sort((a, b) => b.dateFound.localeCompare(a.dateFound));

  const groups = {};
  shown.forEach((i) => {
    const key = `${i.building}|${i.room}`;
    const g = groups[key] ?? { building: i.building, room: i.room, count: 0, latest: '' };
    g.count += 1;
    if (i.dateFound > g.latest) g.latest = i.dateFound;
    groups[key] = g;
  });
  const rows = Object.values(groups).sort((a, b) => (a.building + a.room).localeCompare(b.building + b.room));

  function onKeyDown(e) {
    const i = TABS.indexOf(tab);
    const next = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next]);
    document.getElementById(`tab-${next}`)?.focus();
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Found Items</h1>
          <p className="page-sub">Find an item that was found in the department. No account needed.</p>
        </div>
        <button type="button" className="btn btn-o !mt-0" aria-expanded={showLookup} onClick={() => setShowLookup((s) => !s)}>
          {showLookup ? 'Hide claim status' : 'Check claim status'}
        </button>
      </div>

      {showLookup && <ClaimLookup />}

      {STAFF[role] && (
        <div className="bg-white border border-gray-300 rounded px-3 pb-2 pt-1 mb-4" role="region" aria-label="Staff tools">
          <span className="text-xs font-bold uppercase tracking-wide text-maroon mr-2">Staff tools</span>
          {STAFF[role].map(([to, label]) => <Link key={to} to={to} className="btn btn-o !min-h-[36px] !py-1">{label}</Link>)}
        </div>
      )}

      <div className="flex gap-2 mb-3">
        <input
          type="search"
          className="field"
          placeholder="Search by item, building, room or date, e.g. bag GLE 704"
          aria-label="Search found items"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        {searching && <button type="button" className="btn btn-o !mt-0 shrink-0" onClick={() => setText('')}>Clear</button>}
      </div>

      {error ? (
        <p className="err">Announcements are unavailable. <button type="button" className="btn btn-o" onClick={() => { setItems(null); setError(false); setAttempt((a) => a + 1); }}>Retry</button></p>
      ) : items === null ? (
        <p className="page-sub">Loading…</p>
      ) : (
        <>
          <div role="tablist" aria-label="Item categories" className="flex flex-wrap gap-1 border-b border-gray-400 mb-3" onKeyDown={onKeyDown}>
            {TABS.map((t, i) => (
              <button
                key={t}
                id={`tab-${i}`}
                type="button"
                role="tab"
                aria-selected={tab === t}
                aria-controls="tab-panel"
                tabIndex={tab === t ? 0 : -1}
                onClick={() => setTab(t)}
                className={`min-h-[44px] px-3 py-2 text-sm border border-b-0 rounded-t ${tab === t ? 'bg-maroon text-white font-semibold border-red-900' : 'bg-white text-gray-900 border-gray-400 hover:bg-gray-50'}`}
              >
                {t} ({counts[t] ?? 0})
              </button>
            ))}
          </div>

          <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${TABS.indexOf(tab)}`}>
            {shown.length === 0 ? (
              <p className="page-sub">
                {searching ? `No items match “${text.trim()}”. Try fewer words, or check back later.` : all.length === 0 ? 'No found items at the moment.' : 'No found items in this category.'}
              </p>
            ) : searching ? (
              <>
                <p className="page-sub">{shown.length} {shown.length === 1 ? 'item' : 'items'} found. Select one to claim it.</p>
                <table className="grid-table">
                  <thead><tr><th>Category</th><th>Building</th><th>Room</th><th>Date found</th><th><span className="sr-only">Action</span></th></tr></thead>
                  <tbody>
                    {shown.map((i) => (
                      <tr key={i.itemId}>
                        <td>{i.category}</td><td>{i.building}</td><td>{i.room}</td><td>{i.dateFound}</td>
                        <td><button type="button" className="btn !mt-0 !min-h-[36px] !py-1" onClick={() => setClaimItem(i)}>Claim this item</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <table className="grid-table">
                <thead><tr><th>Notice</th><th>Latest date found</th><th><span className="sr-only">Action</span></th></tr></thead>
                <tbody>
                  {rows.map((g) => (
                    <tr key={`${g.building}|${g.room}`}>
                      <td>{g.count} {tab === 'All' ? '' : `${tab} `}{g.count === 1 ? 'item' : 'items'} found at {g.building}, {g.room}</td>
                      <td>{g.latest}</td>
                      <td><button type="button" className="btn btn-o !mt-0 !min-h-[36px] !py-1" onClick={() => setText(`${g.building} ${g.room}`)}>View items</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {claimItem && <ClaimDialog key={claimItem.itemId} item={claimItem} onClose={() => setClaimItem(null)} />}
    </>
  );
}
