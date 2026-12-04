import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { BUILDINGS, CATEGORIES, PICKUP_LOCATIONS } from '../lib/constants.js';
import { registerItem, todayStr, validateRegistration } from '../lib/items.js';

const empty = () => ({ category: '', description: '', building: '', room: '', dateFound: todayStr(), claimLocation: '' });

// SC-03: Faculty and the Administrator register a found item (UC-03, FR-05 to FR-07).
export default function RegisterItem() {
  const { user, profile, role } = useAuth();
  const navigate = useNavigate();
  const [values, setValues] = useState(empty);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [doneId, setDoneId] = useState('');

  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));
  const row = (id, label, input, hint) => (
    <tr>
      <th scope="row"><label htmlFor={id}>{label}</label></th>
      <td>{input}</td>
      <td className={errors[id] ? 'err' : 'text-[var(--wc-muted)] text-xs'} id={`${id}-msg`} role={errors[id] ? 'alert' : undefined}>{errors[id] || hint}</td>
    </tr>
  );

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const found = validateRegistration(values, files);
    setErrors(found);
    setServerError('');
    if (Object.keys(found).length) return; // FR-07: save nothing if any check fails
    setBusy(true);
    try {
      setDoneId(await registerItem({ user, profile, values, files }));
    } catch (err) {
      setServerError(err.message || 'The item could not be saved. Your entries are kept; try again.'); // UC-03 E1
    } finally {
      setBusy(false);
    }
  }

  function again() {
    setValues(empty());
    setFiles([]);
    setErrors({});
    setDoneId('');
  }

  if (doneId) {
    return (
      <>
        <h1 className="page-title">Register Found Item</h1>
        <table className="grid-table kv"><tbody>
          <tr><th scope="row">Status</th><td role="status">Item registered and published to the front page.</td></tr>
          <tr><th scope="row">Item ID</th><td className="font-mono">{doneId}</td></tr>
        </tbody></table>
        <button type="button" className="btn" onClick={again}>Register another item</button>
        <Link to={role === 'Administrator' ? '/items' : '/my-items'} className="btn btn-o">{role === 'Administrator' ? 'Item Management' : 'My Items'}</Link>
      </>
    );
  }

  return (
    <>
      <h1 className="page-title">Register Found Item</h1>
      <p className="page-sub">Photos are compressed before upload.</p>
      <form onSubmit={submit} noValidate>
        <table className="grid-table kv">
          <thead><tr><th>Field</th><th>Input</th><th>Rule</th></tr></thead>
          <tbody>
            {row('category', 'Category', (
              <select id="category" className="field" value={values.category} onChange={set('category')} aria-describedby="category-msg">
                <option value="">Select…</option>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>), 'Required')}
            {row('description', 'Description', <textarea id="description" className="field" rows={3} maxLength={500} value={values.description} onChange={set('description')} aria-describedby="description-msg" />, 'Required, up to 500 characters; Faculty and Administrator only')}
            {row('building', 'Building', (
              <select id="building" className="field" value={values.building} onChange={set('building')} aria-describedby="building-msg">
                <option value="">Select…</option>
                {BUILDINGS.map((b) => <option key={b}>{b}</option>)}
              </select>), 'Required')}
            {row('room', 'Room or area', <input id="room" className="field" maxLength={20} value={values.room} onChange={set('room')} aria-describedby="room-msg" />, 'Required, up to 20 characters')}
            {row('dateFound', 'Date found', <input id="dateFound" className="field" type="date" max={todayStr()} value={values.dateFound} onChange={set('dateFound')} aria-describedby="dateFound-msg" />, 'Not later than today')}
            {row('claimLocation', 'Claim location', (
              <select id="claimLocation" className="field" value={values.claimLocation} onChange={set('claimLocation')} aria-describedby="claimLocation-msg">
                <option value="">Select…</option>
                {PICKUP_LOCATIONS.map((p) => <option key={p}>{p}</option>)}
              </select>), 'Required; where the owner collects the item once approved')}
            {row('photos', 'Photos', (
              <>
                <input id="photos" className="field" type="file" multiple accept="image/jpeg,image/png" onChange={(e) => setFiles(Array.from(e.target.files))} aria-describedby="photos-msg" />
                {files.length > 0 && <ul className="mt-1 text-xs">{files.map((f) => <li key={f.name}>{f.name} ({Math.round(f.size / 1024)} KB)</li>)}</ul>}
              </>), 'Optional; up to 3 files, JPEG or PNG, up to 10 MB each')}
          </tbody>
        </table>
        {serverError && <p className="err" role="alert">{serverError}</p>}
        <button type="submit" className="btn" disabled={busy}>{busy ? 'Saving…' : 'Submit'}</button>
        <button type="button" className="btn btn-o" onClick={() => navigate('/')} disabled={busy}>Cancel</button>
      </form>
    </>
  );
}
