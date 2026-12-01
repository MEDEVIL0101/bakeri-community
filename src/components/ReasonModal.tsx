import { useState } from 'react';
import { Modal } from './AuthModals';

export type ReasonResult = { reason: string; days: number | null };

/**
 * One dialog for "why?" questions: removing content, muting someone, reporting.
 * Preset reasons as chips, plus a free-text note. `durations` adds a length picker (mutes).
 */
export function ReasonModal({ title, intro, reasons, confirmLabel, danger, durations, onConfirm, onClose }: {
  title: string; intro?: string; reasons: string[]; confirmLabel: string; danger?: boolean;
  durations?: { label: string; days: number | null }[];
  onConfirm: (r: ReasonResult) => Promise<void>; onClose: () => void;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [days, setDays] = useState<number | null>(durations?.[0]?.days ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reason = [pick, note.trim()].filter(Boolean).join(': ');
  return (
    <Modal label={title} onClose={onClose}>
      <form className="stack reason-modal" onSubmit={async (e) => {
        e.preventDefault();
        if (!reason) { setError('Pick a reason or add a note.'); return; }
        setBusy(true); setError(null);
        try { await onConfirm({ reason: reason.slice(0, 500), days }); onClose(); }
        catch (err) { setError((err as Error).message); setBusy(false); }
      }}>
        <h2>{title}</h2>
        {intro && <p className="muted">{intro}</p>}
        <div className="chips" role="radiogroup" aria-label="Reason">
          {reasons.map((r) => (
            <button type="button" key={r} role="radio" aria-checked={pick === r} className={`chip ${pick === r ? 'on' : ''}`} onClick={() => setPick(pick === r ? null : r)}>{r}</button>
          ))}
        </div>
        {durations && (
          <label className="field"><span>For how long?</span>
            <select value={days ?? ''} onChange={(e) => setDays(e.target.value ? Number(e.target.value) : null)}>
              {durations.map((d) => <option key={d.label} value={d.days ?? ''}>{d.label}</option>)}
            </select>
          </label>
        )}
        <label className="field"><span>Note <em className="muted">(optional)</em></span>
          <textarea rows={2} maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything the team should know" />
        </label>
        {error && <div className="error">{error}</div>}
        <div className="composer-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className={`btn ${danger ? 'btn-danger' : ''}`} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

export const MUTE_DURATIONS = [
  { label: '1 day', days: 1 }, { label: '3 days', days: 3 }, { label: '7 days', days: 7 }, { label: '30 days', days: 30 }, { label: 'Permanently', days: null },
];
