import { useCallback, useEffect, useState } from 'react';
import { Plus, Star, Pencil, Trash2 } from 'lucide-react';
import { api } from '../../api.js';
import { useLang, errorText } from '../../i18n.jsx';
import { PageHead, Modal, Field, Empty, Spinner, Alert, toast } from '../../components/ui.jsx';
import DistrictSelect from '../../components/DistrictSelect.jsx';
import { districtName, regionName, fmtPhone } from '../../format.js';

const BLANK = { contact_name: '', phone: '', district: '', detail_address: '', tag: '', is_default: false };

export default function AddressBook() {
  const { t, lang } = useLang();
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);

  const load = useCallback(() => api.get('/addresses').then((r) => setList(r.addresses)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function makeDefault(a) {
    const r = await api.post(`/addresses/${a.address_id}/default`);
    setList(r.addresses);
    toast(t('book.defaultSet'));
  }
  async function remove(a) {
    if (!window.confirm(t('book.confirmDelete', { name: a.contact_name }))) return;
    await api.del(`/addresses/${a.address_id}`);
    toast(t('book.deleted'));
    load();
  }

  return (
    <div className="page">
      <PageHead
        eyebrow={t('book.eyebrow')}
        title={t('book.title')}
        desc={t('book.desc')}
        actions={<button className="btn primary" type="button" onClick={() => setEdit(BLANK)}><Plus size={16} /> {t('book.add')}</button>}
      />
      {!list ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty text={t('book.empty')} />
      ) : (
        <div className="grid3">
          {list.map((a) => (
            <div key={a.address_id} className={`card address ${a.is_default ? 'is-default' : ''}`}>
              <div className="row-between">
                <strong>{a.contact_name}</strong>
                <span>{a.tag && <span className="tag">{a.tag}</span>} {a.is_default && <span className="tag accent">{t('book.default')}</span>}</span>
              </div>
              <div className="small">{fmtPhone(a.phone)}</div>
              <div className="small muted">{a.detail_address}</div>
              <div className="small muted">{districtName(a.district, lang)}, {regionName(a.city, lang)}</div>
              <div className="action-row">
                {!a.is_default && <button className="btn ghost xs" type="button" onClick={() => makeDefault(a)}><Star size={14} /> {t('book.setDefault')}</button>}
                <button className="btn ghost xs" type="button" onClick={() => setEdit(a)}><Pencil size={14} /> {t('common.edit')}</button>
                <button className="btn ghost xs danger-text" type="button" onClick={() => remove(a)}><Trash2 size={14} /> {t('common.delete')}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {edit && <AddressForm initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function AddressForm({ initial, onClose, onSaved }) {
  const { t } = useLang();
  const [f, setF] = useState(initial);
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
  async function save() {
    try {
      if (initial.address_id) await api.put(`/addresses/${initial.address_id}`, f);
      else await api.post('/addresses', f);
      toast(t('book.saved'));
      onSaved();
    } catch (ex) {
      setErrors(ex.fields);
      setErr(ex);
    }
  }
  return (
    <Modal
      title={initial.address_id ? t('book.edit') : t('book.add')}
      onClose={onClose}
      footer={<><button className="btn ghost" type="button" onClick={onClose}>{t('common.cancel')}</button><button className="btn primary" type="button" onClick={save}>{t('common.save')}</button></>}
    >
      <div className="grid2">
        <Field label={t('field.contactName')} error={errors.contact_name}><input value={f.contact_name} onChange={set('contact_name')} /></Field>
        <Field label={t('field.phone')} error={errors.phone}><div className="input-prefix"><span>+852</span><input value={f.phone} onChange={set('phone')} /></div></Field>
        <Field label={t('field.district')} error={errors.district}><DistrictSelect value={f.district} onChange={set('district')} /></Field>
        <Field label={t('field.tag')}><input value={f.tag || ''} onChange={set('tag')} placeholder={t('ph.tag')} /></Field>
      </div>
      <Field label={t('field.address')} error={errors.detail_address}><input value={f.detail_address} onChange={set('detail_address')} placeholder={t('ph.address')} /></Field>
      <label className="check"><input type="checkbox" checked={Boolean(f.is_default)} onChange={set('is_default')} /> {t('book.makeDefault')}</label>
      <Alert>{err && !Object.keys(err.fields).length ? errorText(t, err) : null}</Alert>
    </Modal>
  );
}
