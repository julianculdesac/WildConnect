import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CATEGORIES } from '../lib/constants';

const TABS = ['All', ...CATEGORIES];

// SC-01: counts by building and room, with category tabs. Reads publicItems, which holds no descriptions or photos.
export default function FrontPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('All');

  useEffect(() => {
    const q = query(collection(db, 'publicItems'), where('status', '==', 'Available'));
    return onSnapshot(q, (snap) => { setError(false); setItems(snap.docs.map((d) => d.data())); }, () => setError(true));
  }, [attempt]);

  const all = items ?? [];
  const counts = { All: all.length };
  all.forEach((i) => { counts[i.category] = (counts[i.category] ?? 0) + 1; });
  const shown = tab === 'All' ? all : all.filter((i) => i.category === tab);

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
      <h1 className="page-title">Found Items Announcements</h1>
      <p className="page-sub">Counts only. No descriptions, photos, or item IDs. No account needed.</p>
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
            {rows.length === 0 ? (
              <p className="page-sub">{all.length === 0 ? 'No found items at the moment.' : 'No found items in this category.'}</p>
            ) : (
              <table className="grid-table">
                <thead><tr><th>Notice</th><th>Building</th><th>Room</th><th>Latest date found</th></tr></thead>
                <tbody>
                  {rows.map((g) => (
                    <tr key={`${g.building}|${g.room}`}>
                      <td>{g.count} {tab === 'All' ? '' : `${tab} `}{g.count === 1 ? 'item' : 'items'} found at {g.building}, {g.room}</td>
                      <td>{g.building}</td><td>{g.room}</td><td>{g.latest}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
      <Link to="/search" className="btn">Search Found Items</Link>
      <Link to="/status" className="btn btn-o">Check Claim Status</Link>
    </>
  );
}
