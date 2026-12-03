import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useLang, errorText } from '../../i18n.jsx';
import { Pills, Spinner, Empty, Modal, Field, Alert, toast, StatusBadge } from '../../components/ui.jsx';
import { fmtDateTime, fmtPhone } from '../../format.js';

export default function Support() {
  const { t, lang } = useLang();
  const [tab, setTab] = useState('open');
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);

  const load = useCallback(() => api.get(`/admin/tickets?status=${tab}`).then((r) => setList(r.tickets)), [tab]);
  useEffect(() => {
    setList(null);
    load();
  }, [load]);

  return (
    <div className="stack">
      <Pills options={['open', 'in_progress', 'resolved', 'all'].map((k) => ({ key: k, label: k === 'all' ? t('tab.all') : t(`ticketStatus.${k}`) }))} value={tab} onChange={setTab} />
      {!list ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty text={t('sup.none')} />
      ) : (
        list.map((tk) => (
          <div key={tk.ticket_id} className="card ticket">
            <div className="row-between wrap gap">
              <div>
                <span className="mono strong">{tk.ticket_id}</span> · <strong>{t(`ticketCat.${tk.category}`)}</strong> ·{' '}
                <Link className="mono" to={`/parcel/${tk.tracking_number}`}>{tk.tracking_number}</Link> <StatusBadge status={tk.order_status} />
              </div>
              <span className={`badge t-${tk.status}`}>{t(`ticketStatus.${tk.status}`)}</span>
            </div>
            <p>{tk.description}</p>
            <div className="small muted">
              {tk.reporter_name} ({t(`role.${tk.reporter_role}`)}) · {fmtPhone(tk.reporter_phone)} · {fmtDateTime(tk.created_at, lang)}
            </div>
            {tk.resolution && <div className="reply"><strong>{t('tk.reply')}{tk.handler_name ? ` · ${tk.handler_name}` : ''}:</strong> {tk.resolution}</div>}
            {tk.status !== 'resolved' && (
              <div className="action-row">
                <button className="btn primary sm" type="button" onClick={() => setEdit(tk)}>{t('sup.handle')}</button>
              </div>
            )}
          </div>
        ))
      )}
      {edit && <HandleTicket tk={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function HandleTicket({ tk, onClose, onDone }) {
  const { t } = useLang();
  const [resolution, setResolution] = useState(tk.resolution || '');
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  async function save(status) {
    try {
      await api.patch(`/admin/tickets/${tk.ticket_id}`, { status, resolution });
      toast(t('sup.saved'));
      onDone();
    } catch (ex) {
      setErrors(ex.fields);
      setErr(ex);
    }
  }
  return (
    <Modal
      title={`${t('sup.handle')} · ${tk.ticket_id}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" type="button" onClick={() => save('in_progress')}>{t('sup.markProgress')}</button>
          <button className="btn primary" type="button" onClick={() => save('resolved')}>{t('sup.resolve')}</button>
        </>
      }
    >
      <p className="small">{tk.description}</p>
      <Field label={t('sup.resolution')} error={errors.resolution} hint={t('sup.resolutionHint')}>
        <textarea rows={4} value={resolution} onChange={(e) => setResolution(e.target.value)} />
      </Field>
      <p className="small muted">{t('sup.orderHint')} <Link to={`/parcel/${tk.tracking_number}`}>{tk.tracking_number}</Link></p>
      <Alert>{err && !Object.keys(err.fields).length ? errorText(t, err) : null}</Alert>
    </Modal>
  );
}
