// Full-screen "Switching to <mode> mode…" overlay shown while the app swaps between the public student view and the
// Faculty / Administrator tools (sign in, sign out, idle timeout). `mode` is 'Student' | 'Faculty' | 'Administrator',
// or null when nothing is switching. Same look as the overlay in the design preview.
export default function ModeLoadingOverlay({ mode }) {
  if (!mode) return null;
  const toStudent = mode === 'Student';
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="wc-fade-in fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
    >
      <div className="bg-[var(--wc-surface)] text-[var(--wc-ink)] rounded-3xl border border-[var(--wc-border)] shadow-2xl px-7 py-6 flex items-center gap-4 max-w-sm w-full">
        <div
          aria-hidden="true"
          className="w-10 h-10 rounded-full border-4 border-[var(--wc-maroon-tint)] border-t-[var(--wc-maroon-text)] animate-spin shrink-0"
        />
        <div>
          <div className="text-sm font-extrabold text-[var(--wc-ink)]">Switching to {mode} mode…</div>
          <div className="text-xs text-[var(--wc-muted)] mt-0.5">
            {toStudent ? 'Returning to public student view' : `Loading ${mode} tools`}
          </div>
        </div>
      </div>
    </div>
  );
}
