import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus, Truck, CheckCircle2 } from 'lucide-react';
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
  const [result, setResult] = useState(null); // { driver, ok: [tn], failed: [{ tracking_number, error }] }
  const [flash, setFlash] = useState(new Set());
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
  const toggle = (tn) => {
    setResult(null);
    setSelected((s) => {
      const n = new Set(s);
      n.has(tn) ? n.delete(tn) : n.add(tn);
      return n;
    });
  };

  // Suggest drivers whose area covers the selected parcels.
  const regions = new Set([...selected].map((tn) => DISTRICTS[district(orders.find((o) => o.tracking_number === tn))]?.region));
  const isFull = (d) => d.active_tasks >= d.daily_capacity;
  const chosen = drivers.find((d) => d.driver_id === driverId);
  const canAssign = selected.size > 0 && chosen && chosen.status === 'available' && !isFull(chosen) && !busy;

  async function assign() {
    setBusy(true);
    try {
      const r = await api.post('/admin/dispatch', { tracking_numbers: [...selected], driver_id: driverId, task_type: type });
      const ok = r.results.filter((x) => x.ok).map((x) => x.tracking_number);
      const failed = r.results.filter((x) => !x.ok);
      setResult({ driver: chosen?.name || '', ok, failed });
      if (ok.length) {
        toast(t('dis.assignedTo', { n: ok.length, driver: chosen?.name || '' }), 'ok', { detail: ok.join(' · ') });
      } else {
        toast(t('dis.assignedNone'), 'error', { detail: failed.map((f) => `${f.tracking_number}: ${t(`dis.err.${f.error}`)}`).join(' · ') });
      }
      setFlash(new Set(ok));
      setTimeout(() => setFlash(new Set()), 2600);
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
                  <tr key={o.tracking_number} className={`${selected.has(o.tracking_number) ? 'sel' : ''} ${flash.has(o.tracking_number) ? 'flash' : ''}`} onClick={() => toggle(o.tracking_number)}>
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
              const full = isFull(d);
              const unavailable = d.status !== 'available' || full;
              return (
                <label key={d.driver_id} className={`driver-opt ${driverId === d.driver_id ? 'on' : ''} ${unavailable ? 'disabled' : ''}`}>
                  <input type="radio" name="driver" value={d.driver_id} checked={driverId === d.driver_id} disabled={unavailable} onChange={() => { setDriverId(d.driver_id); setResult(null); }} />
                  <Truck size={16} />
                  <span className="grow">
                    <strong>{d.name}</strong> {match && <span className="tag accent">{t('dis.match')}</span>} {full && <span className="tag">{t('dis.full')}</span>}
                    <span className="small muted block">{t(`region.${d.area}`)} · {t('dis.load', { n: d.active_tasks, cap: d.daily_capacity })}{d.status !== 'available' ? ` · ${t('drvStatus.off_duty')}` : ''}</span>
                  </span>
                  <span className="load"><span style={{ width: `${Math.min(100, (d.active_tasks / d.daily_capacity) * 100)}%` }} /></span>
                </label>
              );
            })}
          </div>
          <button className="btn primary block" type="button" disabled={!canAssign} onClick={assign}>{t('dis.assignBtn', { n: selected.size })}</button>
          {result && result.ok.length > 0 && (
            <Alert kind="ok">
              <div className="row gap strong"><CheckCircle2 size={18} /> {t('dis.assignedTo', { n: result.ok.length, driver: result.driver })}</div>
              <div className="mono small">{result.ok.join(' · ')}</div>
            </Alert>
          )}
          {result && result.failed.length > 0 && (
            <Alert kind="warn">
              <div>
                {result.failed.map((r) => (
                  <div key={r.tracking_number}><span className="mono">{r.tracking_number}</span>: {t(`dis.err.${r.error}`)}</div>
                ))}
              </div>
            </Alert>
          )}
        </div>
      </div>
    </div>
  );
}
