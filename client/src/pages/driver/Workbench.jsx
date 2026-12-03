import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Phone, Navigation, ScanLine, PackageCheck, AlertTriangle, Truck } from 'lucide-react';
import { api } from '../../api.js';
import { useLang, errorText, noteText } from '../../i18n.jsx';
import { PageHead, Stat, Pills, Empty, Spinner, Modal, Field, Alert, StatusBadge, toast } from '../../components/ui.jsx';
import { districtName, fmtShort, fmtPhone, money, serviceName } from '../../format.js';

export default function Workbench() {
  const { t, lang } = useLang();
  const [data, setData] = useState(null);
  const [done, setDone] = useState([]);
  const [tab, setTab] = useState('pickup');
  const [action, setAction] = useState(null); // { kind, task }

  const load = useCallback(() => {
    api.get('/driver/tasks').then(setData);
    api.get('/driver/tasks?scope=done').then((r) => setDone(r.tasks));
  }, []);
  useEffect(load, [load]);

  if (!data) return <Spinner />;
  const tasks = tab === 'done' ? done : data.tasks.filter((x) => x.task_type === tab);

  return (
    <div className="page">
      <PageHead
        eyebrow={t('drv.eyebrow')}
        title={t('drv.title', { name: data.driver.name })}
        desc={`${t('drv.desc')} · ${t(`region.${data.driver.area}`)} · ${data.driver.vehicle || ''}`}
        actions={<button className="btn ghost" type="button" onClick={load}><RefreshCw size={16} /> {t('drv.refresh')}</button>}
      />
      <div className="grid3">
        <Stat dark label={t('drv.pickup')} value={data.counts.pickup} onClick={() => setTab('pickup')} />
        <Stat label={t('drv.delivery')} value={data.counts.delivery} onClick={() => setTab('delivery')} />
        <Stat label={t('drv.done')} value={data.counts.done_today} onClick={() => setTab('done')} />
      </div>
      <Pills
        options={[
          { key: 'pickup', label: t('drv.tabPickup'), count: data.counts.pickup },
          { key: 'delivery', label: t('drv.tabDelivery'), count: data.counts.delivery },
          { key: 'done', label: t('drv.tabDone'), count: done.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tasks.length === 0 ? (
        <Empty text={t('drv.empty')} />
      ) : (
        <div className="stack">
          {tasks.map((task) => {
            const pickup = task.task_type === 'pickup';
            const name = pickup ? task.sender_name : task.recipient_name;
            const phone = pickup ? task.sender_phone : task.recipient_phone;
            const district = pickup ? task.sender_district : task.recipient_district;
            const address = pickup ? task.sender_address : task.recipient_address;
            const mapQ = encodeURIComponent(`${address}, ${districtName(district, 'en')}, Hong Kong`);
            return (
              <div key={task.task_id} className="card task-card">
                <div className="parcel-top">
                  <div>
                    <div className="row gap">
                      <span className={`tag ${pickup ? 'accent' : 'blue'}`}>{t(`task.${task.task_type}`)}</span>
                      <span className="mono strong">{task.tracking_number}</span>
                      {task.note && <span className="tag">{noteText(t, task.note)}</span>}
                    </div>
                    <div className="small muted">
                      {serviceName(task.service, lang)} · {t(`item.${task.item_type}`)} · {task.weight} kg · {t('drv.assigned')} {fmtShort(task.assigned_at, lang)}
                    </div>
                  </div>
                  <StatusBadge status={task.order_status} />
                </div>
                <div className="task-addr">
                  <div className="strong">{name} · {fmtPhone(phone)}</div>
                  <div>{address}</div>
                  <div className="muted small">{districtName(district, lang)}</div>
                  {task.remark && <div className="small">📝 {task.remark}</div>}
                  {!pickup && task.payment_method === 'cod' && <div className="tag warn">{t('drv.collectCod', { fee: money(task.shipping_fee) })}</div>}
                </div>
                {tab !== 'done' ? (
                  <div className="action-row">
                    <a className="btn ghost sm" href={`tel:+852${phone}`}><Phone size={14} /> {t('drv.call')}</a>
                    <a className="btn ghost sm" href={`https://www.google.com/maps/search/?api=1&query=${mapQ}`} target="_blank" rel="noreferrer"><Navigation size={14} /> {t('drv.navigate')}</a>
                    {pickup && <button className="btn primary sm" type="button" onClick={() => setAction({ kind: 'pickup', task })}><ScanLine size={14} /> {t('drv.scanPickup')}</button>}
                    {!pickup && task.order_status === 'line_haul' && (
                      <button className="btn primary sm" type="button" onClick={() => setAction({ kind: 'start', task })}><Truck size={14} /> {t('drv.scanLoad')}</button>
                    )}
                    {!pickup && task.order_status === 'out_for_delivery' && (
                      <button className="btn primary sm" type="button" onClick={() => setAction({ kind: 'deliver', task })}><PackageCheck size={14} /> {t('drv.deliver')}</button>
                    )}
                    <button className="btn ghost sm danger-text" type="button" onClick={() => setAction({ kind: 'exception', task })}><AlertTriangle size={14} /> {t('drv.exception')}</button>
                  </div>
                ) : (
                  <div className="small muted">
                    {t(`taskStatus.${task.task_status}`)} · {fmtShort(task.completed_at, lang)} {task.note ? `· ${noteText(t, task.note)}` : ''}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {action && <TaskAction {...action} onClose={() => setAction(null)} onDone={() => { setAction(null); load(); }} />}
    </div>
  );
}

const ENDPOINT = { pickup: 'pickup', start: 'start-delivery', deliver: 'deliver', exception: 'exception' };

/** Scan / proof-of-delivery / exception dialogs. Scanning = typing or scanning the barcode on the waybill. */
function TaskAction({ kind, task, onClose, onDone }) {
  const { t } = useLang();
  const [v, setV] = useState({ scanned: '', signed_by: kind === 'deliver' ? task.recipient_name : '', proof_note: '', reason: '' });
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const needsScan = kind === 'pickup' || kind === 'start';

  async function submit(e) {
    e?.preventDefault();
    setBusy(true);
    try {
      await api.post(`/driver/tasks/${task.task_id}/${ENDPOINT[kind]}`, v);
      toast(t(`drv.ok.${kind}`, { tn: task.tracking_number }));
      onDone();
    } catch (ex) {
      setErrors(ex.fields);
      setErr(ex);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t(`drv.title.${kind}`)}
      onClose={onClose}
      footer={<><button className="btn ghost" type="button" onClick={onClose}>{t('common.cancel')}</button><button className={`btn ${kind === 'exception' ? 'danger' : 'primary'}`} type="button" disabled={busy} onClick={submit}>{t('common.confirm')}</button></>}
    >
      <form onSubmit={submit}>
        <p className="small muted">{t(`drv.help.${kind}`)} <span className="mono">{task.tracking_number}</span></p>
        {needsScan && (
          <Field label={t('drv.scanLabel')} error={errors.scanned}>
            <div className="row gap">
              <input autoFocus value={v.scanned} onChange={set('scanned')} placeholder="SJ……" className="mono" />
              <button type="button" className="btn ghost sm" onClick={() => setV((x) => ({ ...x, scanned: task.tracking_number }))} title={t('drv.simulate')}>
                <ScanLine size={14} /> {t('drv.simulate')}
              </button>
            </div>
          </Field>
        )}
        {kind === 'deliver' && (
          <>
            <Field label={t('drv.signedBy')} error={errors.signed_by}><input value={v.signed_by} onChange={set('signed_by')} /></Field>
            <Field label={t('drv.proof')}><input value={v.proof_note} onChange={set('proof_note')} placeholder={t('drv.proofPh')} /></Field>
          </>
        )}
        {kind === 'exception' && (
          <Field label={t('drv.reason')} error={errors.reason}>
            <div className="chip-row">
              {['r1', 'r2', 'r3', 'r4'].map((r) => (
                <button key={r} type="button" className={`chip ${v.reason === t(`drv.reasons.${r}`) ? 'on' : ''}`} onClick={() => setV((x) => ({ ...x, reason: t(`drv.reasons.${r}`) }))}>{t(`drv.reasons.${r}`)}</button>
              ))}
            </div>
            <input value={v.reason} onChange={set('reason')} />
          </Field>
        )}
        {kind === 'exception' && task.task_type === 'pickup' && <p className="small muted">{t('drv.pickupFailNote')}</p>}
        <Alert>{err && !Object.keys(err.fields).length ? errorText(t, err) : null}</Alert>
      </form>
    </Modal>
  );
}
