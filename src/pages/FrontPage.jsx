import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';

// SC-01: counts by building and room only. Reads publicItems, which holds no descriptions or photos (FR-11, FR-12).
export default function FrontPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const q = query(collection(db, 'publicItems'), where('status', '==', 'Available'));
    return onSnapshot(q, (snap) => { setError(false); setItems(snap.docs.map((d) => d.data())); }, () => setError(true));
  }, [attempt]);

  const groups = {};
  (items ?? []).forEach((i) => {
    const key = `${i.building}|${i.room}`;
    const g = groups[key] ?? { building: i.building, room: i.room, count: 0, latest: '' };
    g.count += 1;
    if (i.dateFound > g.latest) g.latest = i.dateFound;
    groups[key] = g;
  });
  const rows = Object.values(groups).sort((a, b) => (a.building + a.room).localeCompare(b.building + b.room));

  return (
    <>
      <h1 className="page-title">Found Items Announcements</h1>
      <p className="page-sub">Counts only. No descriptions, photos, or item IDs. No account needed.</p>
      {error ? (
        <p className="err">Announcements are unavailable. <button type="button" className="btn btn-o" onClick={() => { setItems(null); setError(false); setAttempt((a) => a + 1); }}>Retry</button></p>
      ) : items === null ? (
        <p className="page-sub">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="page-sub">No found items at the moment.</p>
      ) : (
        <table className="grid-table">
          <thead><tr><th>Notice</th><th>Building</th><th>Room</th><th>Latest date found</th></tr></thead>
          <tbody>
            {rows.map((g) => (
              <tr key={`${g.building}|${g.room}`}>
                <td>{g.count} {g.count === 1 ? 'item' : 'items'} found at {g.building}, {g.room}</td>
                <td>{g.building}</td><td>{g.room}</td><td>{g.latest}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Link to="/search" className="btn">Search Found Items</Link>
      <Link to="/status" className="btn btn-o">Check Claim Status</Link>
    </>
  );
}
