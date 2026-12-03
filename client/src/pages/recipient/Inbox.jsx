import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PenLine, AlertCircle, Clock, Phone } from 'lucide-react';
import { api } from '../../api.js';
import { useLang, errorText } from '../../i18n.jsx';
import { useAuth } from '../../auth.jsx';
import { PageHead, Stat, StatusBadge, Empty, Spinner, Pills, Modal, toast } from '../../components/ui.jsx';
import { Progress } from '../../components/Timeline.jsx';
import { ReportIssueDialog } from '../../components/Dialogs.jsx';
import { fmtDateTime, districtName, prettyTn, serviceName, fmtPhone, money } from '../../format.js';

const ACTIVE = ['pending_pickup', 'picked_up', 'sorting', 'line_haul', 'out_for_delivery', 'delivery_exception'];

export default function Inbox() {
  const { t, lang } = useLang();
  const { user } = useAuth();
  const [list, setList] = useState(null);
  const [tab, setTab] = useState('active');
  const [issue, setIssue] = useState(null);
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null); // parcel awaiting sign-off confirmation

  const load = useCallback(() => api.get('/recipient/parcels').then((r) => setList(r.parcels)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function sign(tn) {
    setBusy(tn);
    try {
      await api.post(`/recipient/parcels/${tn}/sign`);
      toast(t('in.signed'));
      setConfirm(null);
      load();
    } catch (ex) {
      toast(errorText(t, ex), 'error');
    } finally {
      setBusy(null);
    }
  }

  if (!list) return <Spinner />;
  // Active parcels: the one arriving soonest first (out-for-delivery naturally comes to the top).
  const active = list
    .filter((p) => ACTIVE.includes(p.status))
    .sort((a, b) => (a.estimated_delivery || '9').localeCompare(b.estimated_delivery || '9'));
  const shown = tab === 'active' ? active : list.filter((p) => !ACTIVE.includes(p.status));
  const next = active.find((p) => p.estimated_delivery);
  const outNow = active.find((p) => p.status === 'out_for_delivery');

  return (
    <div className="page">
      <PageHead eyebrow={t('in.eyebrow')} title={t('in.title')} desc={t('in.desc', { phone: fmtPhone(user.phone) })} />
      <div className="grid3">
        <Stat dark label={t('in.onTheWay')} value={active.length} hint={t('in.onTheWayHint')} />
        <Stat label={t('in.nextEta')} value={next ? fmtDateTime(next.estimated_delivery, lang) : '—'} hint={next ? next.tracking_number : t('in.noTransit')} />
        <Stat label={t('in.courier')} value={outNow?.delivery_driver_name || '—'} hint={outNow ? fmtPhone(outNow.delivery_driver_phone) : t('in.dispatchNote')} />
      </div>
      <Pills
        options={[{ key: 'active', label: t('in.tabActive'), count: active.length }, { key: 'history', label: t('in.tabHistory'), count: list.length - active.length }]}
        value={tab}
        onChange={setTab}
      />
      {shown.length === 0 ? (
        <Empty text={t('in.empty')} />
      ) : (
        <div className="stack">
          {shown.map((p) => (
            <div key={p.tracking_number} className={`card inbox-card ${p.status === 'out_for_delivery' ? 'highlight' : ''}`}>
              <div className="parcel-top">
                <div>
                  <div className="mono tn">{prettyTn(p.tracking_number)}</div>
                  <div className="small muted">
                    {t('in.from')} {p.sender_name} · {districtName(p.sender_district, lang)} · {serviceName(p.service, lang)}
                  </div>
                </div>
                <StatusBadge status={p.status} />
              </div>
              <Progress status={p.status} previous={p.previous_status} />
              <div className="row-between wrap gap">
                <div className="small">
                  {p.status === 'delivered' ? (
                    <span>{t('trk.deliveredAt')}: {fmtDateTime(p.delivered_at, lang)} · {t('detail.signedBy')}: {p.signed_by}</span>
                  ) : p.estimated_delivery ? (
                    <span><Clock size={14} /> {t('trk.eta')}: {fmtDateTime(p.estimated_delivery, lang)}</span>
                  ) : null}
                  {p.payment_method === 'cod' && p.status !== 'delivered' && <span className="tag warn">{t('in.codDue', { fee: money(p.shipping_fee) })}</span>}
                  {p.status === 'out_for_delivery' && p.delivery_driver_name && (
                    <span className="block muted"><Phone size={13} /> {p.delivery_driver_name} · {fmtPhone(p.delivery_driver_phone)}</span>
                  )}
                </div>
                <div className="action-row">
                  {p.status === 'out_for_delivery' && (
                    <button className="btn primary sm" type="button" disabled={busy === p.tracking_number} onClick={() => setConfirm(p)}><PenLine size={16} /> {t('in.sign')}</button>
                  )}
                  <Link className="btn ghost sm" to={`/parcel/${p.tracking_number}`}>{t('in.viewTimeline')}</Link>
                  <button className="btn ghost sm" type="button" onClick={() => setIssue(p.tracking_number)}><AlertCircle size={16} /> {t('issue.title')}</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {issue && <ReportIssueDialog trackingNumber={issue} onClose={() => setIssue(null)} />}
      {confirm && (
        <Modal
          title={t('in.signConfirmTitle', { tn: prettyTn(confirm.tracking_number) })}
          onClose={() => setConfirm(null)}
          footer={
            <>
              <button className="btn ghost" type="button" onClick={() => setConfirm(null)}>{t('common.cancel')}</button>
              <button className="btn primary" type="button" disabled={busy === confirm.tracking_number} onClick={() => sign(confirm.tracking_number)}>
                <PenLine size={16} /> {t('in.sign')}
              </button>
            </>
          }
        >
          <p>{t('in.signConfirmBody')}</p>
          {confirm.payment_method === 'cod' && <p className="tag warn">{t('in.signConfirmCod', { fee: money(confirm.shipping_fee) })}</p>}
        </Modal>
      )}
    </div>
  );
}
