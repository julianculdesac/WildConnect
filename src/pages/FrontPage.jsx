import { useCallback, useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { CATEGORIES } from '../lib/constants';
import ClaimDialog from '../components/ClaimDialog.jsx';

const TABS = ['All', ...CATEGORIES];
const QUICK_SEARCHES = ['GLE 704', 'Library', 'Electronics', 'Bag'];

// The one screen: browse notices, search, view anonymized location inventory, and submit a claim.
export default function FrontPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('All');
  const [text, setText] = useState('');
  const [drawerKey, setDrawerKey] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [claimItem, setClaimItem] = useState(null);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setTimeout(() => {
      setDrawerKey(null);
    }, 300);
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'publicItems'), where('status', '==', 'Available'));
    return onSnapshot(
      q,
      (snap) => {
        setError(false);
        setItems(snap.docs.map((d) => d.data()));
      },
      () => setError(true)
    );
  }, [attempt]);

  useEffect(() => {
    if (!drawerKey) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerKey, closeDrawer]);

  const all = items ?? [];
  const counts = { All: all.length };
  all.forEach((i) => {
    counts[i.category] = (counts[i.category] ?? 0) + 1;
  });

  // Keyword search over category, building, room and date found only (FR-13). Descriptions are never public.
  const tokens = text.toLowerCase().split(/\s+/).filter(Boolean);
  const searching = tokens.length > 0;
  const shown = all
    .filter((i) => tab === 'All' || i.category === tab)
    .filter(
      (i) =>
        !searching ||
        tokens.every((t) => `${i.category} ${i.building} ${i.room} ${i.dateFound} ${i.itemId}`.toLowerCase().includes(t))
    )
    .sort((a, b) => b.dateFound.localeCompare(a.dateFound));

  const groups = {};
  shown.forEach((i) => {
    const key = `${i.building}|${i.room}`;
    const g = groups[key] ?? { key, building: i.building, room: i.room, items: [], latest: '' };
    g.items.push(i);
    if (i.dateFound > g.latest) g.latest = i.dateFound;
    groups[key] = g;
  });
  const rows = Object.values(groups).sort((a, b) => (a.building + a.room).localeCompare(b.building + b.room));
  const drawerGroup = drawerKey ? rows.find((g) => g.key === drawerKey) ?? null : null;

  function openDrawer(key) {
    setDrawerKey(key);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setDrawerOpen(true));
    });
  }

  function onKeyDown(e) {
    const i = TABS.indexOf(tab);
    const next =
      e.key === 'ArrowRight'
        ? (i + 1) % TABS.length
        : e.key === 'ArrowLeft'
          ? (i + TABS.length - 1) % TABS.length
          : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next]);
    document.getElementById(`tab-${next}`)?.focus();
  }

  function resetAllFilters() {
    setTab('All');
    setText('');
  }

  return (
    <>
      <div className="space-y-7">
      {/* Soft Mist-Grey Hero & Search Card */}
      <section className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] shadow-sm p-6 sm:p-8 relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[#7A1C2A]/[0.05] pointer-events-none" />
        <div className="absolute right-12 -bottom-20 w-48 h-48 rounded-full bg-[#D99B26]/[0.08] pointer-events-none" />

        <div className="max-w-3xl mx-auto text-center relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100/80 border border-emerald-300/80 text-emerald-900 text-xs font-semibold mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
            No account needed to browse or start a claim
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--wc-ink)]">Found Items</h1>
          <p className="mt-1.5 text-sm sm:text-base text-[var(--wc-muted)]">
            Find an item that was found in the department.
          </p>

          <div className="mt-6">
            <label htmlFor="search-found-items" className="sr-only">
              Search found items
            </label>
            <div className="relative flex items-center">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[var(--wc-muted)]">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                </svg>
              </div>
              <input
                id="search-found-items"
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Search by item, building, room or date, e.g. bag GLE 704"
                className="w-full pl-12 pr-24 py-3.5 sm:py-4 rounded-2xl bg-[var(--wc-recessed)] border border-[var(--wc-border-strong)] text-[var(--wc-ink)] placeholder-[var(--wc-subtle)] text-sm sm:text-base focus:outline-none focus:bg-[var(--wc-surface)] focus:border-[#7A1C2A] focus:ring-4 focus:ring-[#7A1C2A]/10 transition-all"
              />
              {searching && (
                <button
                  type="button"
                  onClick={() => setText('')}
                  className="absolute right-3 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--wc-ink)] bg-[var(--wc-chip)] hover:bg-[#CBD2DC] transition-colors"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--wc-muted)]">
              <span className="font-medium">Try searching:</span>
              {QUICK_SEARCHES.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setText(term)}
                  className="px-2.5 py-1 rounded-lg bg-[var(--wc-recessed)] hover:bg-[var(--wc-hover)] border border-[var(--wc-border)] text-[var(--wc-ink)] font-medium transition-colors"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {error ? (
        <div className="bg-[var(--wc-surface)] rounded-3xl border border-red-300 p-6 flex items-center justify-between gap-4">
          <p className="err">Announcements are unavailable right now.</p>
          <button
            type="button"
            className="btn !mt-0"
            onClick={() => {
              setItems(null);
              setError(false);
              setAttempt((a) => a + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : items === null ? (
        <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-8 text-center text-[var(--wc-muted)]">
          Loading found items…
        </div>
      ) : (
        <>
          {/* Category Filter Pills */}
          <section aria-label="Item categories" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--wc-muted)]">Filter by Category</h2>
              {(tab !== 'All' || searching) && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs font-semibold text-[var(--wc-maroon-text)] hover:underline transition-opacity"
                >
                  Reset filters
                </button>
              )}
            </div>

            <div
              role="tablist"
              aria-label="Item categories"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 flex-wrap"
              onKeyDown={onKeyDown}
            >
              {TABS.map((t, i) => {
                const count = counts[t] ?? 0;
                const isActive = tab === t;
                const isZero = count === 0;
                return (
                  <button
                    key={t}
                    id={`tab-${i}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls="tab-panel"
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => setTab(t)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-all duration-150 whitespace-nowrap ${
                      isActive
                        ? 'bg-[#7A1C2A] text-white border-[#7A1C2A] shadow-sm'
                        : isZero
                          ? 'bg-[var(--wc-recessed)] text-[var(--wc-subtle)] border-[var(--wc-border)] hover:bg-[var(--wc-hover)] hover:text-[var(--wc-muted)]'
                          : 'bg-[var(--wc-surface)] text-[var(--wc-ink)] border-[var(--wc-border)] hover:border-[#7A1C2A]/50 hover:bg-[var(--wc-maroon-tint)]/50'
                    }`}
                  >
                    <span>{t}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition-colors ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : isZero
                            ? 'bg-[var(--wc-chip)] text-[#5D6878]'
                            : 'bg-[var(--wc-surface)] text-[var(--wc-ink)]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Notice Section (Location-Only Privacy View) */}
          <section id="tab-panel" role="tabpanel" aria-labelledby={`tab-${TABS.indexOf(tab)}`} className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--wc-border)] pb-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="text-lg sm:text-xl font-bold text-[var(--wc-ink)]">Notice</h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--wc-chip)] text-[var(--wc-ink)]">
                    {rows.length} {rows.length === 1 ? 'location' : 'locations'} · {shown.length}{' '}
                    {shown.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[var(--wc-muted)] mt-0.5">
                  Select a campus location below to view logged item categories and submit an ownership verification claim.
                </p>
              </div>

              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-red-50 border border-red-300 text-xs font-semibold text-red-800 shadow-sm self-start sm:self-auto">
                <svg className="w-4 h-4 text-[var(--wc-red-icon)] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                </svg>
                <span>Item details hidden to prevent false claims</span>
              </div>
            </div>

            {rows.length === 0 ? (
              <div className="bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-12 text-center transition-all">
                <div className="w-14 h-14 rounded-2xl bg-[var(--wc-recessed)] border border-[var(--wc-border)] text-[var(--wc-muted)] mx-auto flex items-center justify-center mb-4">
                  <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
                  </svg>
                </div>
                <h3 className="text-base font-bold text-[var(--wc-ink)]">No matching locations found</h3>
                <p className="text-sm text-[var(--wc-muted)] max-w-md mx-auto mt-1">
                  {searching
                    ? `No items match “${text.trim()}”. Try fewer words or clear your filters.`
                    : all.length === 0
                      ? 'No found items at the moment.'
                      : 'No found items in this category.'}
                </p>
                {(searching || tab !== 'All') && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] transition-colors"
                  >
                    Clear all filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {rows.map((g) => {
                  const count = g.items.length;
                  const itemLabel = count === 1 ? '1 item found' : `${count} items found`;
                  const categoriesPreview = [...new Set(g.items.map((i) => i.category))];
                  return (
                    <article
                      key={g.key}
                      className="group bg-[var(--wc-surface)] rounded-3xl border border-[var(--wc-border)] p-6 shadow-sm hover:shadow-md hover:border-[#7A1C2A]/40 transition-all duration-200 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-[var(--wc-maroon-tint)] text-[#7A1C2A] flex items-center justify-center shrink-0 group-hover:bg-[#7A1C2A] group-hover:text-white transition-colors duration-200">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z" />
                            </svg>
                          </div>

                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[var(--wc-gold-tint)] text-[var(--wc-amber-ink)] border border-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                            {itemLabel}
                          </span>
                        </div>

                        <div className="mt-4">
                          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--wc-muted)]">{g.building}</div>
                          <h3 className="text-lg font-extrabold text-[var(--wc-ink)] mt-0.5 group-hover:text-[var(--wc-maroon-text)] transition-colors duration-200">
                            {itemLabel} at {g.building}, {g.room}
                          </h3>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {categoriesPreview.map((cat) => (
                            <span
                              key={cat}
                              className="px-2.5 py-0.5 rounded-lg bg-[var(--wc-recessed)] border border-[var(--wc-border)] text-[var(--wc-ink)] text-xs font-medium"
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="mt-6 pt-4 border-t border-[var(--wc-border-subtle)] flex items-center justify-between gap-3">
                        <div>
                          <span className="block text-[11px] font-medium text-[var(--wc-muted)] uppercase tracking-wider">
                            Latest date found
                          </span>
                          <div className="text-sm font-semibold text-[var(--wc-ink)] flex items-center gap-1.5 mt-0.5">
                            <svg className="w-4 h-4 text-[var(--wc-muted)]" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                            </svg>
                            <span>{g.latest}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openDrawer(g.key)}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#7A1C2A] text-white hover:bg-[#631521] transition-all shadow-sm shrink-0"
                        >
                          <span>View items</span>
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                          </svg>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}

      </div>

      {/* Slide-Over Location Inventory Drawer — full right-side standout panel */}
      {drawerGroup && (
        <>
          <div
            className={`fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-300 ${
              drawerOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            onClick={closeDrawer}
          />
          <aside
            aria-labelledby="drawer-location-title"
            className={`fixed inset-y-0 right-0 z-50 w-full sm:w-[75vw] md:w-[55vw] lg:w-[46vw] max-w-2xl bg-[var(--wc-canvas)] text-[var(--wc-ink)] shadow-[-24px_0_60px_rgba(0,0,0,0.35)] border-l-4 border-[#D99B26] transform transition-transform duration-300 ease-out flex flex-col ${
              drawerOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            {/* Bold Wildcat Maroon & Gold Header */}
            <div className="px-6 sm:px-8 py-6 bg-[#7A1C2A] text-white border-b-4 border-[#D99B26] flex items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E2430] bg-[#D99B26] px-3 py-1 rounded-full mb-2.5 shadow-sm">
                  <svg className="w-3.5 h-3.5 text-[#7A1C2A]" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                  </svg>
                  Location Inventory
                </div>
                <h3 id="drawer-location-title" className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  {drawerGroup.building}, {drawerGroup.room}
                </h3>
                <p className="text-xs sm:text-sm text-white/80 mt-1">
                  {drawerGroup.items.length} {drawerGroup.items.length === 1 ? 'item' : 'items'} found · Latest date:{' '}
                  <span className="font-semibold text-[#F6EEDB]">{drawerGroup.latest}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close drawer"
                className="p-2.5 rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-5">
              <div className="p-4 rounded-2xl bg-[var(--wc-amber-bg)] border border-[var(--wc-amber-border)] text-xs sm:text-sm text-[var(--wc-amber-ink)] flex items-start gap-3 shadow-sm">
                <svg className="w-5 h-5 text-[var(--wc-amber-icon)] shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                </svg>
                <div>
                  <span className="font-bold">Privacy &amp; Anti-Theft Protection:</span> Specific item descriptions, colors, and
                  brands are withheld. Select an entry below to submit identifying details.
                </div>
              </div>

              {drawerGroup.items.map((item) => (
                <div
                  key={item.itemId}
                  className="p-5 rounded-2xl border-2 border-[var(--wc-border)] bg-[var(--wc-surface)] hover:border-[#7A1C2A] shadow-sm hover:shadow-md transition-all space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-3 py-1 rounded-lg bg-[#7A1C2A] text-white text-xs font-bold tracking-wide">
                      {item.category}
                    </span>
                    <span className="font-mono text-xs font-bold text-[#1E2430] bg-[#D99B26]/25 px-3 py-1 rounded-lg border border-[#D99B26]/50">
                      #{item.itemId}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[var(--wc-recessed)] border border-[var(--wc-border)]">
                      <span className="block text-[11px] uppercase tracking-wider text-[var(--wc-muted)]">Date Found</span>
                      <span className="font-bold text-sm text-[var(--wc-ink)] mt-0.5 block">{item.dateFound}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-[var(--wc-recessed)] border border-[var(--wc-border)]">
                      <span className="block text-[11px] uppercase tracking-wider text-[var(--wc-muted)]">Item Details</span>
                      <span className="font-bold text-sm text-[var(--wc-maroon-text)] mt-0.5 flex items-center gap-1.5">
                        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                        </svg>
                        Withheld
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      closeDrawer();
                      setClaimItem(item);
                    }}
                    className="w-full py-3 px-4 rounded-xl text-sm font-bold bg-[#7A1C2A] text-white hover:bg-[#631521] shadow-sm transition-colors flex items-center justify-center gap-2"
                  >
                    <span>Submit Claim</span>
                    <svg className="w-4 h-4 text-[#D99B26]" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>

            <div className="px-6 sm:px-8 py-4 border-t border-[var(--wc-border)] bg-[var(--wc-surface)] flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[var(--wc-muted)]">Ownership verification required upon pickup.</span>
              <button
                type="button"
                onClick={closeDrawer}
                className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[var(--wc-recessed)] border border-[var(--wc-border-strong)] text-[var(--wc-ink)] hover:bg-[var(--wc-hover)] transition-colors"
              >
                Done
              </button>
            </div>
          </aside>
        </>
      )}

      {claimItem && <ClaimDialog key={claimItem.itemId} item={claimItem} onClose={() => setClaimItem(null)} />}
    </>
  );
}