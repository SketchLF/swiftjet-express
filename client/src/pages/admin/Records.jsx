import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Download } from 'lucide-react';
import { api, download } from '../../api.js';
import { useLang, errorText } from '../../i18n.jsx';
import { Pills, StatusBadge, Spinner, Empty, toast } from '../../components/ui.jsx';
import DistrictSelect from '../../components/DistrictSelect.jsx';
import { fmtShort, money, districtName } from '../../format.js';

const TABS = ['all', 'pending', 'transit', 'delivering', 'delivered', 'exception', 'cancelled'];

export default function Records() {
  const { t, lang } = useLang();
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [district, setDistrict] = useState('');
  const [rows, setRows] = useState(null);

  const params = new URLSearchParams({ status: tab, ...(q.trim() ? { q: q.trim() } : {}), ...(district ? { district } : {}) }).toString();
  useEffect(() => {
    const id = setTimeout(() => api.get(`/admin/orders?${params}`).then((r) => setRows(r.orders)), 200);
    return () => clearTimeout(id);
  }, [params]);

  return (
    <div className="stack">
      <div className="toolbar">
        <Pills options={TABS.map((k) => ({ key: k, label: t(`tab.${k}`) }))} value={tab} onChange={setTab} />
      </div>
      <div className="toolbar">
        <div className="search grow">
          <Search size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('rec.search')} />
        </div>
        <div className="w-220"><DistrictSelect value={district} onChange={setDistrict} /></div>
        <button
          className="btn ghost"
          type="button"
          onClick={() => download(`/admin/orders.csv?${params}`, 'swiftjet-orders.csv').catch((ex) => toast(errorText(t, ex), 'error'))}
        >
          <Download size={16} /> {t('rec.export')}
        </button>
      </div>
      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty text={t('ms.empty')} />
      ) : (
        <div className="card flush">
          <table className="table">
            <thead>
              <tr>
                <th>{t('col.tracking')}</th>
                <th>{t('col.sender')}</th>
                <th>{t('col.recipient')}</th>
                <th>{t('col.route')}</th>
                <th>{t('col.drivers')}</th>
                <th>{t('col.fee')}</th>
                <th>{t('col.created')}</th>
                <th>{t('col.status')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.tracking_number}>
                  <td><Link className="mono" to={`/parcel/${o.tracking_number}`}>{o.tracking_number}</Link></td>
                  <td>{o.sender_name}</td>
                  <td>{o.recipient_name}</td>
                  <td className="small">{districtName(o.sender_district, lang)} → {districtName(o.recipient_district, lang)}</td>
                  <td className="small">{o.pickup_driver_name || '—'} / {o.delivery_driver_name || '—'}</td>
                  <td>{money(o.shipping_fee)}</td>
                  <td className="small muted">{fmtShort(o.created_at, lang)}</td>
                  <td><StatusBadge status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="table-foot small muted">{t('rec.count', { n: rows.length })}</div>
        </div>
      )}
    </div>
  );
}
