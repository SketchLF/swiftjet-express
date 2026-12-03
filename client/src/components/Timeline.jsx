import { Check, AlertTriangle, X } from 'lucide-react';
import { useLang, noteText } from '../i18n.jsx';
import { fmtDateTime, MAIN_STEPS } from '../format.js';

/** Vertical timeline from TrackingLog entries (newest first). */
export function Timeline({ logs, showNotes = false }) {
  const { t, lang } = useLang();
  const items = [...logs].reverse();
  return (
    <ol className="timeline">
      {items.map((l, i) => {
        const bad = ['delivery_exception', 'cancelled', 'returning', 'returned'].includes(l.status_node);
        return (
          <li key={l.log_id ?? `${l.status_node}-${l.timestamp}`} className={`${i === 0 ? 'latest' : ''} ${bad ? 'bad' : ''}`}>
            <span className="tl-dot">{bad ? (l.status_node === 'cancelled' ? <X size={12} /> : <AlertTriangle size={12} />) : <Check size={12} />}</span>
            <div className="tl-body">
              <div className="tl-title">{t(`event.${l.status_node}`)}</div>
              <div className="tl-meta">
                {fmtDateTime(l.timestamp, lang)} · {lang === 'zh' ? l.location_zh || l.location : l.location}
              </div>
              {showNotes && l.description && <div className="tl-note">“{noteText(t, l.description)}”</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Horizontal 6-step progress bar. Off-path statuses (exception/return/cancel) are shown as a flag. */
export function Progress({ status, previous }) {
  const { t } = useLang();
  const ref = MAIN_STEPS.includes(status) ? status : previous;
  const idx = MAIN_STEPS.indexOf(ref);
  const off = !MAIN_STEPS.includes(status);
  return (
    <div className={`progress ${off ? `off s-${status}` : ''}`}>
      {MAIN_STEPS.map((s, i) => (
        <div key={s} className={`step ${i <= idx ? 'done' : ''} ${i === idx ? 'current' : ''}`}>
          <span className="step-dot" />
          <span className="step-label">{t(`status.${s}`)}</span>
        </div>
      ))}
    </div>
  );
}
