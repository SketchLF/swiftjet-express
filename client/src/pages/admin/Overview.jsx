import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { api } from '../../api.js';
import { useLang } from '../../i18n.jsx';
import { Stat, Spinner, StatusBadge } from '../../components/ui.jsx';
import { money, fmtShort, districtName } from '../../format.js';
import { STATUSES } from '../../../../server/services/stateMachine.js';

export default function Overview() {
  const { t, lang } = useLang();
  const nav = useNavigate();
  const [s, setS] = useState(null);
  const [recent, setRecent] = useState([]);
  useEffect(() => {
    api.get('/admin/stats').then(setS);
    api.get('/admin/orders').then((r) => setRecent(r.orders.slice(0, 6)));
  }, []);
  if (!s) return <Spinner />;
  const max = Math.max(1, ...Object.values(s.by_status));

  return (
    <div className="stack">
      <div className="grid4">
        <Stat label={t('ad.statOrders')} value={s.total_orders} hint={t('ad.hintToday', { n: s.today_orders })} onClick={() => nav('/admin/orders')} />
        <Stat label={t('ad.statPending')} value={s.pending_pickup} hint={t('ad.hintUnassigned', { n: s.unassigned_pickup })} onClick={() => nav('/admin/dispatch')} />
        <Stat label={t('ad.statTransit')} value={s.in_transit + s.out_for_delivery} hint={t('ad.hintTransit', { n: s.out_for_delivery })} onClick={() => nav('/admin/transit')} />
        <Stat label={t('ad.statTickets')} value={s.open_tickets} hint={t('ad.hintExceptions', { n: s.exceptions })} onClick={() => nav('/admin/tickets')} />
      </div>
      <div className="grid-2-1">
        <div className="card">
          <h3>{t('ad.byStatus')}</h3>
          <div className="bars">
            {STATUSES.map((st) => (
              <div key={st} className="bar-row">
                <span className="bar-label">{t(`status.${st}`)}</span>
                <span className="bar-track"><span className={`bar-fill s-${st}`} style={{ width: `${((s.by_status[st] || 0) / max) * 100}%` }} /></span>
                <span className="bar-n">{s.by_status[st] || 0}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="stack">
          <div className="card dark-card">
            <div className="stat-label">{t('ad.revenue')}</div>
            <div className="stat-value">{money(s.revenue)}</div>
            <div className="small">{t('ad.delivered', { count: s.delivered })}</div>
          </div>
          <div className="card">
            <div className="stat-label">{t('ad.focus')}</div>
            <p>{t('ad.focusBody', { pending: s.unassigned_pickup, delivery: s.awaiting_delivery_driver, tickets: s.open_tickets, exceptions: s.exceptions })}</p>
            <Link className="linkish" to="/admin/dispatch">{t('admin.goDispatch')} <ArrowUpRight size={14} /></Link>
          </div>
        </div>
      </div>
      <div className="card flush">
        <div className="card-head pad">
          <h3>{t('ad.recent')}</h3>
          <Link to="/admin/orders" className="linkish">{t('ad.viewAll')} <ArrowUpRight size={14} /></Link>
        </div>
        <table className="table">
          <tbody>
            {recent.map((o) => (
              <tr key={o.tracking_number}>
                <td><Link className="mono" to={`/parcel/${o.tracking_number}`}>{o.tracking_number}</Link></td>
                <td>{o.sender_name} → {o.recipient_name}</td>
                <td className="small">{districtName(o.sender_district, lang)} → {districtName(o.recipient_district, lang)}</td>
                <td className="small muted">{fmtShort(o.created_at, lang)}</td>
                <td><StatusBadge status={o.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
