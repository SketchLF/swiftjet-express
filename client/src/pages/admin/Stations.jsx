import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Building2, Truck } from 'lucide-react';
import { api } from '../../api.js';
import { useLang, errorText } from '../../i18n.jsx';
import { Spinner, Modal, Field, Alert, toast } from '../../components/ui.jsx';
import DistrictSelect from '../../components/DistrictSelect.jsx';
import { districtName, regionName, fmtPhone, REGION_KEYS } from '../../format.js';

/** Manage stations and driver accounts. */
export default function Stations() {
  const { t, lang } = useLang();
  const [stations, setStations] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [edit, setEdit] = useState(null);
  const [newDriver, setNewDriver] = useState(false);

  const load = useCallback(() => {
    api.get('/admin/stations').then((r) => setStations(r.stations));
    api.get('/admin/drivers').then((r) => setDrivers(r.drivers));
  }, []);
  useEffect(load, [load]);

  async function toggleDriver(d) {
    try {
      await api.post(`/admin/drivers/${d.driver_id}/status`, { status: d.status === 'available' ? 'off_duty' : 'available' });
      load();
    } catch (ex) {
      toast(errorText(t, ex), 'error');
    }
  }

  if (!stations) return <Spinner />;
  return (
    <div className="stack">
      <div className="card flush">
        <div className="card-head pad">
          <h3><Building2 size={18} /> {t('st.title')}</h3>
          <button className="btn primary sm" type="button" onClick={() => setEdit({})}><Plus size={14} /> {t('st.add')}</button>
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>{t('st.code')}</th>
              <th>{t('st.name')}</th>
              <th>{t('field.district')}</th>
              <th>{t('st.manager')}</th>
              <th>{t('field.phone')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {stations.map((s) => (
              <tr key={s.station_id}>
                <td className="mono strong">{s.station_code}</td>
                <td>{lang === 'zh' ? s.station_name_zh || s.station_name : s.station_name}</td>
                <td>{districtName(s.district, lang)} <span className="small muted">{regionName(s.city, lang)}</span></td>
                <td>{s.manager_name || '—'}</td>
                <td>{s.contact_phone ? fmtPhone(s.contact_phone) : '—'}</td>
                <td className="right"><button className="btn ghost xs" type="button" onClick={() => setEdit(s)}><Pencil size={13} /> {t('common.edit')}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="small muted pad">{t('st.routingNote')}</p>
      </div>

      <div className="card flush">
        <div className="card-head pad">
          <h3><Truck size={18} /> {t('st.drivers')}</h3>
          <button className="btn primary sm" type="button" onClick={() => setNewDriver(true)}><Plus size={14} /> {t('st.addDriver')}</button>
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>{t('field.name')}</th>
              <th>{t('field.phone')}</th>
              <th>{t('st.area')}</th>
              <th>{t('st.vehicle')}</th>
              <th>{t('st.today')}</th>
              <th>{t('col.status')}</th>
            </tr>
          </thead>
          <tbody>
            {drivers.map((d) => (
              <tr key={d.driver_id}>
                <td>{d.name} <span className="small muted mono">{d.driver_id}</span></td>
                <td>{fmtPhone(d.phone)}</td>
                <td>{t(`region.${d.area}`)}</td>
                <td className="small">{d.vehicle || '—'}</td>
                <td className="small">{t('dis.load', { n: d.active_tasks, cap: d.daily_capacity })} · {t('st.doneToday', { n: d.completed_today })}</td>
                <td>
                  <button className={`badge clickable d-${d.status}`} type="button" onClick={() => toggleDriver(d)} title={t('st.toggle')}>{t(`drvStatus.${d.status}`)}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && <StationForm initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
      {newDriver && <DriverForm onClose={() => setNewDriver(false)} onSaved={() => { setNewDriver(false); load(); }} />}
    </div>
  );
}

function StationForm({ initial, onClose, onSaved }) {
  const { t } = useLang();
  const [f, setF] = useState({ station_code: '', station_name: '', station_name_zh: '', district: '', manager_name: '', contact_phone: '', ...initial });
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  async function save() {
    try {
      if (initial.station_id) await api.put(`/admin/stations/${initial.station_id}`, f);
      else await api.post('/admin/stations', f);
      toast(t('st.saved'));
      onSaved();
    } catch (ex) {
      setErrors(ex.fields);
      setErr(ex);
    }
  }
  return (
    <Modal title={initial.station_id ? t('st.edit') : t('st.add')} onClose={onClose} footer={<button className="btn primary" type="button" onClick={save}>{t('common.save')}</button>}>
      <div className="grid2">
        <Field label={t('st.code')} error={errors.station_code} hint="e.g. MKK"><input value={f.station_code} onChange={set('station_code')} /></Field>
        <Field label={t('field.district')} error={errors.district}><DistrictSelect value={f.district} onChange={set('district')} /></Field>
        <Field label={t('st.nameEn')} error={errors.station_name}><input value={f.station_name} onChange={set('station_name')} /></Field>
        <Field label={t('st.nameZh')}><input value={f.station_name_zh || ''} onChange={set('station_name_zh')} /></Field>
        <Field label={t('st.manager')}><input value={f.manager_name || ''} onChange={set('manager_name')} /></Field>
        <Field label={t('field.phone')} error={errors.contact_phone}><input value={f.contact_phone || ''} onChange={set('contact_phone')} /></Field>
      </div>
      <Alert>{err && !Object.keys(err.fields).length ? errorText(t, err) : null}</Alert>
    </Modal>
  );
}

function DriverForm({ onClose, onSaved }) {
  const { t } = useLang();
  const [f, setF] = useState({ name: '', phone: '', area: 'kowloon', vehicle: '', daily_capacity: 20, password: '' });
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  async function save() {
    try {
      await api.post('/admin/drivers', { ...f, daily_capacity: Number(f.daily_capacity) });
      toast(t('st.driverCreated'));
      onSaved();
    } catch (ex) {
      setErrors(ex.fields);
      setErr(ex);
    }
  }
  return (
    <Modal title={t('st.addDriver')} onClose={onClose} footer={<button className="btn primary" type="button" onClick={save}>{t('common.save')}</button>}>
      <div className="grid2">
        <Field label={t('field.name')} error={errors.name}><input value={f.name} onChange={set('name')} /></Field>
        <Field label={t('field.phone')} error={errors.phone}><input value={f.phone} onChange={set('phone')} /></Field>
        <Field label={t('st.area')} error={errors.area}>
          <select value={f.area} onChange={set('area')}>{REGION_KEYS.map((r) => <option key={r} value={r}>{t(`region.${r}`)}</option>)}</select>
        </Field>
        <Field label={t('st.vehicle')}><input value={f.vehicle} onChange={set('vehicle')} /></Field>
        <Field label={t('st.capacity')} error={errors.daily_capacity}><input type="number" min="1" max="100" value={f.daily_capacity} onChange={set('daily_capacity')} /></Field>
        <Field label={t('st.initialPw')} error={errors.password}><input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
      </div>
      <Alert>{err && !Object.keys(err.fields).length ? errorText(t, err) : null}</Alert>
    </Modal>
  );
}
