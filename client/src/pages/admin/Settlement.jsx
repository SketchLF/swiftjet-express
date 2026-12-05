import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useLang, errorText } from '../../i18n.jsx';
import { Stat, Pills, Spinner, Empty, toast } from '../../components/ui.jsx';
import { money, fmtShort, channelLabel } from '../../format.js';
import { DRIVER_PAYOUT } from '../../../../server/config.js';

export default function Settlement() {
  const { t, lang } = useLang();
  const [tab, setTab] = useState('all');
  const [data, setData] = useState(null);

  const load = useCallback(() => api.get(`/admin/settlements${tab === 'all' ? '' : `?status=${tab}`}`).then(setData), [tab]);
  useEffect(() => {
    load();
  }, [load]);

  async function reconcile(id) {
    try {
      await api.post(`/admin/settlements/${id}/reconcile`);
      toast(t('set.reconciled'));
      load();
    } catch (ex) {
      toast(errorText(t, ex), 'error');
    }
  }

  if (!data) return <Spinner />;
  const s = data.summary;
  return (
    <div className="stack">
      <div className="grid4">
        <Stat dark label={t('payStatus.paid')} value={money(s.paid.total)} hint={t('set.records', { n: s.paid.count })} />
        <Stat label={t('payStatus.collected')} value={money(s.collected.total)} hint={t('set.collectedHint', { n: s.collected.count })} onClick={() => setTab('collected')} />
        <Stat label={t('payStatus.unpaid')} value={money(s.unpaid.total)} hint={t('set.unpaidHint', { n: s.unpaid.count })} onClick={() => setTab('unpaid')} />
        <Stat label={t('payStatus.refunded')} value={money(s.refunded.total)} hint={t('set.records', { n: s.refunded.count })} onClick={() => setTab('refunded')} />
      </div>
      <div className="grid-2-1 collapse-lg">
        <div className="stack">
          <Pills options={['all', 'paid', 'collected', 'unpaid', 'refunded', 'void'].map((k) => ({ key: k, label: k === 'all' ? t('tab.all') : t(`payStatus.${k}`) }))} value={tab} onChange={setTab} />
          {data.settlements.length === 0 ? (
            <Empty text={t('set.none')} />
          ) : (
            <div className="card flush">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t('col.tracking')}</th>
                    <th>{t('set.payer')}</th>
                    <th>{t('field.payment')}</th>
                    <th>{t('set.amount')}</th>
                    <th>{t('col.status')}</th>
                    <th>{t('set.txn')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.settlements.map((x) => (
                    <tr key={x.settlement_id}>
                      <td className="nowrap"><Link className="mono" to={`/parcel/${x.tracking_number}`}>{x.tracking_number}</Link></td>
                      <td>{x.payer_name}</td>
                      <td className="nowrap">{channelLabel(t, x.payment_method)}</td>
                      <td className="nowrap">{money(x.amount)}</td>
                      <td><span className={`pay pay-${x.payment_status}`}>{t(`payStatus.${x.payment_status}`)}</span></td>
                      <td className="small muted mono">{x.transaction_id || '—'}<div>{x.settled_at ? fmtShort(x.settled_at, lang) : ''}</div></td>
                      <td className="right">
                        {x.payment_status === 'collected' && <button className="btn primary xs" type="button" onClick={() => reconcile(x.settlement_id)}>{t('set.reconcile')}</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="stack">
          {s.by_method?.length > 0 && (
            <div className="card">
              <h3>{t('set.byMethod')}</h3>
              <p className="small muted">{t('set.byMethodHint')}</p>
              <div className="bars">
                {s.by_method.map((m) => (
                  <div className="bar-row money-row" key={m.method}>
                    <span>{channelLabel(t, m.method)} <span className="muted">· {m.count}</span></span>
                    <span className="bar-track"><span className="bar-fill pay-bar" style={{ width: `${Math.max(2, (m.total / s.by_method[0].total) * 100)}%` }} /></span>
                    <span className="bar-n nowrap">{money(m.total)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="card">
            <h3>{t('set.payouts')}</h3>
            <p className="small muted">{t('set.payoutRule', { p: money(DRIVER_PAYOUT.pickup), d: money(DRIVER_PAYOUT.delivery) })}</p>
            <table className="table compact">
              <thead>
                <tr>
                  <th>{t('role.driver')}</th>
                  <th>{t('task.pickup')}</th>
                  <th>{t('task.delivery')}</th>
                  <th className="right">{t('set.payout')}</th>
                </tr>
              </thead>
              <tbody>
                {data.payouts.map((p) => (
                  <tr key={p.driver_id}>
                    <td>{p.name}<div className="small muted">{t(`region.${p.area}`)}</div></td>
                    <td>{p.pickups}</td>
                    <td>{p.deliveries}</td>
                    <td className="right strong nowrap">{money(p.payout)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
