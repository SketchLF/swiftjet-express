import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Printer, AlertCircle, PenLine, XCircle, Phone } from 'lucide-react';
import { api } from '../api.js';
import { useLang, errorText } from '../i18n.jsx';
import { useAuth } from '../auth.jsx';
import { StatusBadge, Spinner, Alert, toast } from '../components/ui.jsx';
import { Timeline, Progress } from '../components/Timeline.jsx';
import { ReportIssueDialog, CancelDialog } from '../components/Dialogs.jsx';
import { fmtDateTime, districtName, regionName, serviceName, prettyTn, money, fmtPhone, paymentLabel } from '../format.js';

export default function ParcelDetail() {
  const { tn } = useParams();
  const { t, lang } = useLang();
  const { user } = useAuth();
  const [o, setO] = useState(null);
  const [err, setErr] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get(`/orders/${tn}`).then(setO).catch(setErr);
  }, [tn]);
  useEffect(load, [load]);

  async function act(path, body, msgKey) {
    setBusy(true);
    try {
      await api.post(path, body);
      toast(t(msgKey));
      load();
    } catch (ex) {
      toast(errorText(t, ex), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (err) {
    return (
      <div className="page narrow">
        <Alert>{errorText(t, err)}</Alert>
        <Link to="/tracking">{t('detail.back')}</Link>
      </div>
    );
  }
  if (!o) return <Spinner />;

  const isAdmin = user.role === 'admin';
  const isOwner = user.role === 'shipper';
  const isRecipient = user.role === 'recipient';
  const done = o.status === 'delivered';

  return (
    <div className="page">
      <Link className="back" to={isAdmin ? '/admin/orders' : isOwner ? '/shipments' : isRecipient ? '/inbox' : '/driver'}>
        <ArrowLeft size={16} /> {t('detail.back')}
      </Link>
      <div className="card detail-head">
        <div>
          <div className="mono tn lg">{prettyTn(o.tracking_number)}</div>
          <div className="muted small">{serviceName(o.service, lang)} · {t('detail.created')} {fmtDateTime(o.created_at, lang)}</div>
        </div>
        <StatusBadge status={o.status} />
      </div>

      <div className="card">
        <Progress status={o.status} previous={o.previous_status} />
        {o.status === 'delivery_exception' && <Alert kind="warn"><AlertCircle size={16} /> {t('detail.exception')}: {o.exception_reason}</Alert>}
        {o.status === 'cancelled' && <Alert kind="info">{t('detail.cancelled')}: {o.cancel_reason}</Alert>}
        <div className="action-row">
          {(isOwner || isAdmin) && o.status !== 'cancelled' && (
            <Link className="btn ghost sm" to={`/waybill/${o.tracking_number}`} target="_blank"><Printer size={16} /> {t('ms.waybill')}</Link>
          )}
          {o.can_cancel && (
            <button className="btn ghost sm danger-text" type="button" onClick={() => setDialog('cancel')}><XCircle size={16} /> {t('ms.cancel')}</button>
          )}
          {isRecipient && o.status === 'out_for_delivery' && (
            <button className="btn primary sm" type="button" disabled={busy} onClick={() => act(`/recipient/parcels/${o.tracking_number}/sign`, {}, 'in.signed')}>
              <PenLine size={16} /> {t('in.sign')}
            </button>
          )}
          {(isOwner || isRecipient) && o.status !== 'cancelled' && (
            <button className="btn ghost sm" type="button" onClick={() => setDialog('issue')}><AlertCircle size={16} /> {t('issue.title')}</button>
          )}
          {isAdmin && <AdminActions o={o} busy={busy} act={act} />}
        </div>
      </div>

      <div className="detail-grid">
        <div className="card">
          <h3>{t('detail.timeline')}</h3>
          <Timeline logs={o.timeline} showNotes />
        </div>
        <div className="stack">
          <div className="card two-col">
            <Party title={t('detail.from')} name={o.sender_name} phone={o.sender_phone} district={o.sender_district} city={o.sender_city} address={o.sender_address} />
            <Party title={t('detail.to')} name={o.recipient_name} phone={o.recipient_phone} district={o.recipient_district} city={o.recipient_city} address={o.recipient_address} />
          </div>
          <div className="card">
            <h3>{t('detail.parcel')}</h3>
            <dl className="facts">
              <dt>{t('field.itemType')}</dt><dd>{t(`item.${o.item_type}`)}</dd>
              <dt>{t('field.weight')}</dt><dd>{o.weight} kg</dd>
              <dt>{t('field.dimensions')}</dt><dd>{o.dimensions ? `${o.dimensions} cm` : '—'}</dd>
              <dt>{t('field.declared')}</dt><dd>{money(o.declared_value)} {o.insured ? `· ${t('field.insured')}` : ''}</dd>
              <dt>{t('field.payment')}</dt><dd>{paymentLabel(t, o.payment_method, o.settlement?.payment_method)} · <span className={`pay pay-${o.settlement?.payment_status}`}>{t(`payStatus.${o.settlement?.payment_status}`)}</span></dd>
              <dt>{t('field.freight')}</dt><dd className="strong">{money(o.shipping_fee)}</dd>
              <dt>{done ? t('trk.deliveredAt') : t('trk.eta')}</dt><dd>{done ? fmtDateTime(o.delivered_at, lang) : fmtDateTime(o.estimated_delivery, lang)}</dd>
              {o.signed_by && (<><dt>{t('detail.signedBy')}</dt><dd>{o.signed_by}</dd></>)}
              <dt>{t('detail.route')}</dt>
              <dd>{(lang === 'zh' ? o.origin_station_info?.station_name_zh : o.origin_station_info?.station_name) || '—'} → {(lang === 'zh' ? o.dest_station_info?.station_name_zh : o.dest_station_info?.station_name) || '—'}</dd>
              {o.remark && (<><dt>{t('field.remark')}</dt><dd>{o.remark}</dd></>)}
            </dl>
          </div>
          <div className="card">
            <h3>{t('detail.drivers')}</h3>
            <DriverLine label={t('detail.pickupDriver')} d={o.pickup_driver_info} />
            <DriverLine label={t('detail.deliveryDriver')} d={o.delivery_driver_info} />
          </div>
          {o.tickets.length > 0 && (
            <div className="card">
              <h3>{t('detail.tickets')}</h3>
              {o.tickets.map((tk) => (
                <div key={tk.ticket_id} className="row-between small">
                  <span className="mono">{tk.ticket_id}</span>
                  <span>{t(`ticketCat.${tk.category}`)}</span>
                  <span className={`badge t-${tk.status}`}>{t(`ticketStatus.${tk.status}`)}</span>
                </div>
              ))}
            </div>
          )}
          {isAdmin && o.tasks?.length > 0 && (
            <div className="card">
              <h3>{t('detail.tasks')}</h3>
              <div className="table-wrap">
                <table className="table compact">
                  <tbody>
                    {o.tasks.map((tk) => (
                      <tr key={tk.task_id}>
                        <td className="mono small">{tk.task_id}</td>
                        <td>{t(`task.${tk.task_type}`)}</td>
                        <td>{tk.driver_name}</td>
                        <td><span className={`badge k-${tk.task_status}`}>{t(`taskStatus.${tk.task_status}`)}</span></td>
                        <td className="small muted">{fmtDateTime(tk.assigned_at, lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {dialog === 'issue' && <ReportIssueDialog trackingNumber={o.tracking_number} onClose={() => setDialog(null)} onDone={load} />}
      {dialog === 'cancel' && (
        <CancelDialog
          trackingNumber={o.tracking_number}
          endpoint={isAdmin ? `/admin/orders/${o.tracking_number}/cancel` : `/shipper/orders/${o.tracking_number}/cancel`}
          onClose={() => setDialog(null)}
          onDone={load}
        />
      )}
    </div>
  );
}

function AdminActions({ o, busy, act }) {
  const { t } = useLang();
  const tn = o.tracking_number;
  return (
    <>
      {o.status === 'picked_up' && (
        <button className="btn primary sm" disabled={busy} type="button" onClick={() => act('/admin/transit', { tracking_numbers: [tn], action: 'arrive' }, 'admin.moved')}>{t('tr.arrive')}</button>
      )}
      {o.status === 'sorting' && (
        <button className="btn primary sm" disabled={busy} type="button" onClick={() => act('/admin/transit', { tracking_numbers: [tn], action: 'linehaul' }, 'admin.moved')}>{t('tr.linehaul')}</button>
      )}
      {(o.status === 'pending_pickup' || o.status === 'line_haul') && <Link className="btn primary sm" to="/admin/dispatch">{t('admin.goDispatch')}</Link>}
      {o.status === 'delivery_exception' && (
        <>
          <button className="btn primary sm" disabled={busy} type="button" onClick={() => act(`/admin/orders/${tn}/exception`, { action: 'resume' }, 'admin.moved')}>
            {t('tr.resume', { status: t(`status.${o.previous_status}`) })}
          </button>
          <button className="btn ghost sm" disabled={busy} type="button" onClick={() => act(`/admin/orders/${tn}/exception`, { action: 'return' }, 'admin.moved')}>{t('tr.return')}</button>
        </>
      )}
      {o.status === 'returning' && (
        <button className="btn primary sm" disabled={busy} type="button" onClick={() => act(`/admin/orders/${tn}/returned`, {}, 'admin.moved')}>{t('tr.returned')}</button>
      )}
    </>
  );
}

function Party({ title, name, phone, district, city, address }) {
  const { lang } = useLang();
  return (
    <div>
      <div className="label">{title}</div>
      <div className="strong">{name}</div>
      <div className="small">{fmtPhone(phone)}</div>
      <div className="small muted">{address}</div>
      <div className="small muted">{districtName(district, lang)}, {regionName(city, lang)}</div>
    </div>
  );
}

function DriverLine({ label, d }) {
  const { t } = useLang();
  return (
    <div className="driver-line">
      <span className="avatar">{d ? d.name.split(' ').map((x) => x[0]).join('').slice(0, 2) : '–'}</span>
      <div>
        <div className="small muted">{label}</div>
        <div>{d ? d.name : t('trk.noDriver')}</div>
        {d && <div className="small muted">{d.vehicle}</div>}
      </div>
      {d && <a className="btn ghost sm" href={`tel:+852${d.phone}`}><Phone size={14} /> {fmtPhone(d.phone)}</a>}
    </div>
  );
}
