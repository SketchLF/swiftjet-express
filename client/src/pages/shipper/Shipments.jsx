import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Printer, XCircle } from 'lucide-react';
import { api } from '../../api.js';
import { useLang } from '../../i18n.jsx';
import { PageHead, Pills, StatusBadge, Empty, Spinner } from '../../components/ui.jsx';
import { CancelDialog } from '../../components/Dialogs.jsx';
import { fmtShort, money, districtName, paymentLabel } from '../../format.js';

const TABS = ['all', 'pending', 'transit', 'delivering', 'delivered', 'exception', 'cancelled'];

export default function Shipments() {
  const { t, lang } = useLang();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const [cancel, setCancel] = useState(null);

  const load = useCallback(() => {
    const params = new URLSearchParams({ status: tab, ...(q.trim() ? { q: q.trim() } : {}) });
    api.get(`/shipper/orders?${params}`).then((r) => setRows(r.orders));
  }, [tab, q]);
  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  const total = rows?.filter((r) => r.status !== 'cancelled').reduce((s, r) => s + r.shipping_fee, 0) || 0;

  return (
    <div className="page">
      <PageHead
        eyebrow={t('ms.eyebrow')}
        title={t('ms.title')}
        desc={t('ms.desc')}
        actions={<Link className="btn primary" to="/ship/new"><Plus size={16} /> {t('ms.new')}</Link>}
      />
      <div className="toolbar">
        <Pills options={TABS.map((k) => ({ key: k, label: t(`tab.${k}`) }))} value={tab} onChange={setTab} />
        <div className="search">
          <Search size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ms.search')} />
        </div>
      </div>
      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty text={t('ms.empty')}><Link to="/ship/new">{t('ms.first')}</Link></Empty>
      ) : (
        <div className="card flush">
          <table className="table">
            <thead>
              <tr>
                <th>{t('col.tracking')}</th>
                <th>{t('col.recipient')}</th>
                <th>{t('col.route')}</th>
                <th>{t('col.created')}</th>
                <th>{t('col.fee')}</th>
                <th>{t('col.status')}</th>
                <th className="right">{t('col.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.tracking_number}>
                  <td><Link className="mono" to={`/parcel/${o.tracking_number}`}>{o.tracking_number}</Link></td>
                  <td>{o.recipient_name}</td>
                  <td className="small">{districtName(o.sender_district, lang)} → {districtName(o.recipient_district, lang)}</td>
                  <td className="small muted">{fmtShort(o.created_at, lang)}</td>
                  <td>{money(o.shipping_fee)} <span className="small muted block">{paymentLabel(t, o.payment_method, o.payment_channel)}</span></td>
                  <td><StatusBadge status={o.status} /></td>
                  <td className="right nowrap">
                    {o.status !== 'cancelled' && (
                      <Link className="btn ghost xs" to={`/waybill/${o.tracking_number}`} target="_blank" title={t('ms.waybill')}><Printer size={14} /> {t('ms.waybill')}</Link>
                    )}
                    {o.status === 'pending_pickup' && (
                      <button className="btn ghost xs danger-text" type="button" onClick={() => setCancel(o.tracking_number)}><XCircle size={14} /> {t('ms.cancel')}</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="table-foot small muted">{t('ms.footer', { count: rows.length, total: money(total) })}</div>
        </div>
      )}
      {cancel && <CancelDialog trackingNumber={cancel} endpoint={`/shipper/orders/${cancel}/cancel`} onClose={() => setCancel(null)} onDone={load} />}
    </div>
  );
}
