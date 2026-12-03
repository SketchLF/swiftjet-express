import { useState } from 'react';
import { api } from '../api.js';
import { useLang, errorText } from '../i18n.jsx';
import { Modal, Field, Alert, toast } from './ui.jsx';
import { TICKET_CATEGORIES } from '../../../server/config.js';

/** Report Issue – creates a support ticket for a parcel. */
export function ReportIssueDialog({ trackingNumber, onClose, onDone }) {
  const { t } = useLang();
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const tk = await api.post('/tickets', { tracking_number: trackingNumber, category, description });
      toast(t('issue.sent', { id: tk.ticket_id }));
      onDone?.(tk);
      onClose();
    } catch (ex) {
      setErrors(ex.fields);
      setErr(ex);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t('issue.title')}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" type="button" onClick={onClose}>{t('common.cancel')}</button>
          <button className="btn primary" type="button" disabled={busy} onClick={submit}>{t('issue.submit')}</button>
        </>
      }
    >
      <p className="muted small">{t('issue.desc', { tn: trackingNumber })}</p>
      <Field label={t('issue.category')} error={errors.category}>
        <div className="chip-row">
          {TICKET_CATEGORIES.map((c) => (
            <button key={c} type="button" className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>{t(`ticketCat.${c}`)}</button>
          ))}
        </div>
      </Field>
      <Field label={t('issue.details')} error={errors.description}>
        <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('issue.placeholder')} />
      </Field>
      <Alert>{err && !Object.keys(err.fields).length ? errorText(t, err) : null}</Alert>
    </Modal>
  );
}

/** Cancel before pickup (shipper or admin). */
export function CancelDialog({ trackingNumber, endpoint, onClose, onDone }) {
  const { t } = useLang();
  const [reason, setReason] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    try {
      const o = await api.post(endpoint, { reason });
      toast(t('cancel.done', { tn: trackingNumber }));
      onDone?.(o);
      onClose();
    } catch (ex) {
      setErr(ex);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={t('cancel.title')}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" type="button" onClick={onClose}>{t('cancel.keep')}</button>
          <button className="btn danger" type="button" disabled={busy} onClick={confirm}>{t('cancel.confirm')}</button>
        </>
      }
    >
      <p>{t('cancel.body', { tn: trackingNumber })}</p>
      <Field label={t('cancel.reason')}>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('cancel.reasonPh')} />
      </Field>
      <Alert>{err && errorText(t, err)}</Alert>
    </Modal>
  );
}
