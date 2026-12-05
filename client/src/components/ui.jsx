import { useEffect, useState } from 'react';
import { X, Inbox as InboxIcon, Loader2, CheckCircle2, AlertTriangle, Info } from 'lucide-react';
import { useLang, fieldError } from '../i18n.jsx';

export function Spinner({ label }) {
  const { t } = useLang();
  return (
    <div className="spinner" role="status">
      <Loader2 className="spin" size={20} /> {label || t('common.loading')}
    </div>
  );
}

export function StatusBadge({ status }) {
  const { t } = useLang();
  return <span className={`badge s-${status}`}>{t(`status.${status}`)}</span>;
}

export function Stat({ label, value, hint, dark, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`stat ${dark ? 'dark' : ''} ${onClick ? 'clickable' : ''}`} onClick={onClick} type={onClick ? 'button' : undefined}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </Tag>
  );
}

export function Empty({ text, children }) {
  return (
    <div className="empty">
      <InboxIcon size={28} strokeWidth={1.5} />
      <p>{text}</p>
      {children}
    </div>
  );
}

export function PageHead({ eyebrow, title, desc, actions }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {desc && <p className="muted lead">{desc}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close" type="button">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/** Labelled input with inline error (TC-03 shows these). */
export function Field({ label, error, hint, children, className = '' }) {
  const { t } = useLang();
  return (
    <label className={`field ${error ? 'has-error' : ''} ${className}`}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error">{fieldError(t, error)}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Alert({ kind = 'error', children }) {
  if (!children) return null;
  return <div className={`alert ${kind}`}>{children}</div>;
}

// --- Toasts -----------------------------------------------------------------
// toast('Saved') · toast('Could not save', 'error') · toast('Assigned 2', 'ok', { detail: 'SJ… → Lee Mei Wai' })
const listeners = new Set();
const TOAST_ICON = { ok: CheckCircle2, error: AlertTriangle, info: Info };
const MAX_TOASTS = 3;
export function toast(message, kind = 'ok', { detail, duration } = {}) {
  const item = { id: Math.random(), message, kind, detail, duration: duration ?? (kind === 'error' ? 8000 : 5000) };
  listeners.forEach((fn) => fn(item));
}
export function Toaster() {
  const { t } = useLang();
  const [items, setItems] = useState([]);
  const dismiss = (id) => setItems((xs) => xs.filter((x) => x.id !== id));
  useEffect(() => {
    const fn = (item) => {
      setItems((xs) => [...xs, item].slice(-MAX_TOASTS));
      setTimeout(() => dismiss(item.id), item.duration);
    };
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);
  return (
    <div className="toaster">
      {items.map((i) => {
        const Icon = TOAST_ICON[i.kind] || Info;
        return (
          <div key={i.id} className={`toast ${i.kind}`} role={i.kind === 'error' ? 'alert' : 'status'}>
            <Icon className="toast-icon" size={22} aria-hidden="true" />
            <div className="toast-body">
              <div className="toast-title">{i.message}</div>
              {i.detail && <div className="toast-detail">{i.detail}</div>}
            </div>
            <button className="icon-btn toast-close" type="button" onClick={() => dismiss(i.id)} aria-label={t('common.close')}>
              <X size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Tabs rendered as pills. options: [{ key, label, count }] */
export function Pills({ options, value, onChange }) {
  return (
    <div className="pills" role="tablist">
      {options.map((o) => (
        <button key={o.key} type="button" role="tab" aria-selected={value === o.key} className={`pill ${value === o.key ? 'active' : ''}`} onClick={() => onChange(o.key)}>
          {o.label}
          {o.count !== undefined && <span className="pill-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
