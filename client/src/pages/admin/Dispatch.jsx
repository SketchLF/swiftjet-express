import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus, Truck } from 'lucide-react';
import { api } from '../../api.js';
import { useLang, errorText } from '../../i18n.jsx';
import { Pills, Spinner, Empty, Alert, toast, StatusBadge } from '../../components/ui.jsx';
import { districtName, fmtShort, regionName } from '../../format.js';
import { DISTRICTS } from '../../../../server/config.js';

/** Driver dispatch: pickups (Pending Pickup) and deliveries (Line-Haul) → assign to a driver by area and load. */
export default function Dispatch() {
  const { t, lang } = useLang();
  const [type, setType] = useState('pickup');
  const [orders, setOrders] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [selected, setSelected] = useState(new Set());
  const [driverId, setDriverId] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get(`/admin/orders?status=${type === 'pickup' ? 'pending_pickup' : 'line_haul'}`).then((r) => setOrders(r.orders));
    api.get('/admin/drivers').then((r) => setDrivers(r.drivers));
  }, [type]);
  useEffect(() => {
    setSelected(new Set());
    setResult(null);
    setOrders(null);
    load();
  }, [load]);

  const district = (o) => (type === 'pickup' ? o.sender_district : o.recipient_district);
  const assigned = (o) => (type === 'pickup' ? o.pickup_driver_name : o.delivery_driver_name);
  const toggle = (tn) => setSelected((s) => {
    const n = new Set(s);
    n.has(tn) ? n.delete(tn) : n.add(tn);
    return n;
  });

  // Suggest drivers whose area covers the selected parcels.
  const regions = new Set([...selected].map((tn) => DISTRICTS[district(orders.find((o) => o.tracking_number === tn))]?.region));

  async function assign() {
    setBusy(true);
    try {
      const r = await api.post('/admin/dispatch', { tracking_numbers: [...selected], driver_id: driverId, task_type: type });
      setResult(r.results);
      const ok = r.results.filter((x) => x.ok).length;
      toast(t('dis.assigned', { n: ok }), ok ? 'ok' : 'error');
      setSelected(new Set());
      load();
    } catch (ex) {
      toast(errorText(t, ex), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <Pills options={[{ key: 'pickup', label: t('dis.pickups') }, { key: 'delivery', label: t('dis.deliveries') }]} value={type} onChange={setType} />
      <p className="muted small">{type === 'pickup' ? t('dis.pickupHelp') : t('dis.deliveryHelp')}</p>
      <div className="grid-2-1">
        <div className="card flush">
          {!orders ? (
            <Spinner />
          ) : orders.length === 0 ? (
            <Empty text={t('dis.none')} />
          ) : (
            <table className="table selectable">
              <thead>
                <tr>
                  <th />
                  <th>{t('col.tracking')}</th>
                  <th>{type === 'pickup' ? t('dis.pickupAt') : t('dis.deliverTo')}</th>
                  <th>{t('dis.current')}</th>
                  <th>{t('col.created')}</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.tracking_number} className={selected.has(o.tracking_number) ? 'sel' : ''} onClick={() => toggle(o.tracking_number)}>
                    <td><input type="checkbox" checked={selected.has(o.tracking_number)} onChange={() => toggle(o.tracking_number)} onClick={(e) => e.stopPropagation()} aria-label={o.tracking_number} /></td>
                    <td><Link className="mono" to={`/parcel/${o.tracking_number}`} onClick={(e) => e.stopPropagation()}>{o.tracking_number}</Link> <StatusBadge status={o.status} /></td>
                    <td>
                      {districtName(district(o), lang)} <span className="small muted">{regionName(DISTRICTS[district(o)]?.region, lang)}</span>
                    </td>
                    <td className="small">{assigned(o) || <span className="tag warn">{t('dis.unassigned')}</span>}</td>
                    <td className="small muted">{fmtShort(o.created_at, lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="card sticky">
          <h3><UserPlus size={18} /> {t('dis.assignTo')}</h3>
          <p className="small muted">{t('dis.selected', { n: selected.size })}</p>
          <div className="stack tight">
            {drivers.map((d) => {
              const match = regions.has(d.area);
              const full = d.active_tasks >= d.daily_capacity;
              return (
                <label key={d.driver_id} className={`driver-opt ${driverId === d.driver_id ? 'on' : ''} ${d.status !== 'available' || full ? 'disabled' : ''}`}>
                  <input type="radio" name="driver" value={d.driver_id} checked={driverId === d.driver_id} disabled={d.status !== 'available'} onChange={() => setDriverId(d.driver_id)} />
                  <Truck size={16} />
                  <span className="grow">
                    <strong>{d.name}</strong> {match && <span className="tag accent">{t('dis.match')}</span>}
                    <span className="small muted block">{t(`region.${d.area}`)} · {t('dis.load', { n: d.active_tasks, cap: d.daily_capacity })}{d.status !== 'available' ? ` · ${t('drvStatus.off_duty')}` : ''}</span>
                  </span>
                  <span className="load"><span style={{ width: `${Math.min(100, (d.active_tasks / d.daily_capacity) * 100)}%` }} /></span>
                </label>
              );
            })}
          </div>
          <button className="btn primary block" type="button" disabled={!selected.size || !driverId || busy} onClick={assign}>{t('dis.assignBtn', { n: selected.size })}</button>
          {result && result.some((r) => !r.ok) && (
            <Alert kind="warn">
              {result.filter((r) => !r.ok).map((r) => (
                <div key={r.tracking_number}>{r.tracking_number}: {t(`dis.err.${r.error}`)}</div>
              ))}
            </Alert>
          )}
        </div>
      </div>
    </div>
  );
}
