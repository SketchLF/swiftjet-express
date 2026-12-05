import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookUser, CheckCircle2, Printer, Ban, Snowflake, Zap, Package, CreditCard, Banknote, QrCode, Nfc, Smartphone, Wallet, MessageCircle } from 'lucide-react';
import { api } from '../../api.js';
import { useLang, errorText, fieldError } from '../../i18n.jsx';
import { useAuth } from '../../auth.jsx';
import { Field, Modal, Alert, PageHead, Empty } from '../../components/ui.jsx';
import DistrictSelect from '../../components/DistrictSelect.jsx';
import { money, prettyTn, districtName, fmtDateTime, SERVICE_KEYS, serviceName, fmtPhone, channelLabel } from '../../format.js';
import { ITEM_TYPES, SERVICES, PAYMENT_METHODS, PAYMENT_CHANNELS } from '../../../../server/config.js';

const EMPTY = {
  sender_name: '', sender_phone: '', sender_district: '', sender_address: '',
  recipient_name: '', recipient_phone: '', recipient_district: '', recipient_address: '',
  service: 'standard', item_type: 'parcel', weight: '1', len: '', wid: '', hei: '',
  declared_value: '', insured: false, payment_method: 'prepaid', payment_channel: 'fps', remark: '',
  save_sender: false, save_recipient: true,
};
const SERVICE_ICON = { standard: Package, same_day: Zap, cold_chain: Snowflake };
// Generic icons only – no payment brand logos.
const CHANNEL_ICON = { fps: QrCode, card: CreditCard, octopus: Nfc, payme: Smartphone, alipayhk: Wallet, wechatpay: MessageCircle };

export default function CreateShipment() {
  const { t, lang } = useLang();
  const { user } = useAuth();
  const [f, setF] = useState(EMPTY);
  const [book, setBook] = useState([]);
  const [picker, setPicker] = useState(null); // 'sender' | 'recipient'
  const [quote, setQuote] = useState(null);
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);

  // Editing a field clears its error so the form reflects what is still wrong.
  const clearErrors = (keys) => setErrors((x) => (keys.some((k) => x[k]) ? Object.fromEntries(Object.entries(x).filter(([k]) => !keys.includes(k))) : x));
  const set = (k) => (e) => {
    setF((x) => ({ ...x, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
    clearErrors(k === 'len' || k === 'wid' || k === 'hei' ? ['dimensions'] : [k]);
  };

  // Prefill the sender with the default address.
  useEffect(() => {
    api.get('/addresses').then(({ addresses }) => {
      setBook(addresses);
      const def = addresses.find((a) => a.is_default);
      setF((x) => ({
        ...x,
        ...(def ? fill('sender', def) : { sender_name: user.name, sender_phone: user.phone }),
      }));
    });
  }, [user]);

  // Live quote from the server's freight engine.
  useEffect(() => {
    const w = Number(f.weight);
    if (!(w > 0)) {
      setQuote(null);
      return undefined;
    }
    const id = setTimeout(() => {
      api
        .post('/quote', { service: f.service, weight: w, sender_district: f.sender_district, recipient_district: f.recipient_district, insured: f.insured, declared_value: Number(f.declared_value) || 0 })
        .then(setQuote)
        .catch(() => setQuote(null));
    }, 250);
    return () => clearTimeout(id);
  }, [f.service, f.weight, f.sender_district, f.recipient_district, f.insured, f.declared_value]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const dims = [f.len, f.wid, f.hei].every(Boolean) ? `${f.len}x${f.wid}x${f.hei}` : '';
    try {
      const res = await api.post('/shipper/orders', { ...f, dimensions: dims, declared_value: f.declared_value || 0 });
      setCreated(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (ex) {
      setErrors(ex.fields || {});
      setErr(ex);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    const o = created.order;
    return (
      <div className="page narrow">
        <div className="card success-card">
          <CheckCircle2 size={40} className="ok-icon" />
          <h1>{t('ship.created')}</h1>
          <div className="mono tn lg">{prettyTn(o.tracking_number)}</div>
          <p className="muted">{t('ship.createdDesc', { fee: money(o.shipping_fee), eta: fmtDateTime(o.estimated_delivery, lang) })}</p>
          <p className="small">
            {o.payment_method === 'prepaid'
              ? t('ship.paidWith', { fee: money(o.shipping_fee), method: channelLabel(t, created.settlement?.payment_method), txn: created.settlement?.transaction_id || '—' })
              : t('ship.codNote')}
          </p>
          <div className="action-row center">
            <Link className="btn primary" to={`/waybill/${o.tracking_number}`} target="_blank"><Printer size={16} /> {t('ms.waybill')}</Link>
            <Link className="btn ghost" to={`/parcel/${o.tracking_number}`}>{t('ship.viewParcel')}</Link>
            <button className="btn ghost" type="button" onClick={() => { setCreated(null); setF((x) => ({ ...EMPTY, ...fill('sender', book.find((a) => a.is_default) || {}) })); setErrors({}); }}>
              {t('ship.another')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const fieldsWithErrors = Object.keys(errors).length;
  return (
    <div className="page">
      <PageHead eyebrow={t('ship.eyebrow')} title={t('ship.title')} desc={t('ship.desc')} />
      {err && (fieldsWithErrors || !Object.keys(err.fields || {}).length) ? <Alert>{fieldsWithErrors ? t('ship.fixErrors', { n: fieldsWithErrors }) : errorText(t, err)}</Alert> : null}
      <form className="ship-grid" onSubmit={submit} noValidate>
        <div className="stack">
          {['sender', 'recipient'].map((p) => (
            <div className="card" key={p}>
              <div className="card-head">
                <div>
                  <h3>{t(`ship.${p}`)}</h3>
                  <p className="muted small">{t(`ship.${p}Desc`)}</p>
                </div>
                <button type="button" className="btn ghost sm" onClick={() => setPicker(p)}><BookUser size={16} /> {t('nav.addresses')}</button>
              </div>
              <div className="grid2">
                <Field label={t('field.name')} error={errors[`${p}_name`]}>
                  <input value={f[`${p}_name`]} onChange={set(`${p}_name`)} />
                </Field>
                <Field label={t('field.phone')} error={errors[`${p}_phone`]}>
                  <div className="input-prefix"><span>+852</span><input value={f[`${p}_phone`]} onChange={set(`${p}_phone`)} inputMode="tel" placeholder="9123 4567" /></div>
                </Field>
                <Field label={t('field.district')} error={errors[`${p}_district`]}>
                  <DistrictSelect value={f[`${p}_district`]} onChange={set(`${p}_district`)} />
                </Field>
                <Field label={t('field.address')} error={errors[`${p}_address`]}>
                  <input value={f[`${p}_address`]} onChange={set(`${p}_address`)} placeholder={t('ph.address')} />
                </Field>
              </div>
              <label className="check">
                <input type="checkbox" checked={f[`save_${p}`]} onChange={set(`save_${p}`)} /> {t('ship.saveToBook')}
              </label>
            </div>
          ))}

          <div className="card">
            <h3>{t('ship.parcel')}</h3>
            <div className="service-grid">
              {SERVICE_KEYS.map((s) => {
                const Icon = SERVICE_ICON[s];
                return (
                  <button type="button" key={s} className={`service ${f.service === s ? 'on' : ''}`} onClick={() => set('service')(s)}>
                    <Icon size={18} />
                    <strong>{serviceName(s, lang)}</strong>
                    <span className="small muted">{t(`svc.${s}`)} · {t('ship.from')} {money(SERVICES[s].base)}</span>
                  </button>
                );
              })}
            </div>
            <div className="grid3">
              <Field label={t('field.itemType')} error={errors.item_type}>
                <select value={f.item_type} onChange={set('item_type')}>
                  {ITEM_TYPES.map((i) => <option key={i} value={i}>{t(`item.${i}`)}</option>)}
                </select>
              </Field>
              <Field label={t('field.weightKg')} error={errors.weight}>
                <input type="number" min="0.1" max="30" step="0.1" value={f.weight} onChange={set('weight')} />
              </Field>
              <Field label={t('field.dimensionsCm')} error={errors.dimensions}>
                <div className="dims">
                  <input type="number" min="1" placeholder="L" value={f.len} onChange={set('len')} aria-label="Length" />
                  <input type="number" min="1" placeholder="W" value={f.wid} onChange={set('wid')} aria-label="Width" />
                  <input type="number" min="1" placeholder="H" value={f.hei} onChange={set('hei')} aria-label="Height" />
                </div>
              </Field>
              <Field label={t('field.declaredHkd')} error={errors.declared_value}>
                <input type="number" min="0" value={f.declared_value} onChange={set('declared_value')} placeholder="0" />
              </Field>
              <Field label={t('field.insurance')}>
                <label className="check inline"><input type="checkbox" checked={f.insured} onChange={set('insured')} /> {t('ship.insure')}</label>
              </Field>
              <Field label={t('field.remark')}>
                <input value={f.remark} onChange={set('remark')} placeholder={t('ph.remark')} maxLength={200} />
              </Field>
            </div>
          </div>
        </div>

        <aside className="ship-aside">
          <div className="card sticky">
            <div className="eyebrow">{t('ship.estimate')}</div>
            <div className="big-price">{quote ? money(quote.total) : '—'}</div>
            {quote && (
              <dl className="facts tight">
                <dt>{t('ship.base', { svc: serviceName(f.service, lang) })}</dt><dd>{money(quote.base)}</dd>
                {quote.extraKg > 0 && (<><dt>{t('ship.extraKg', { n: quote.extraKg })}</dt><dd>{money(quote.weightCharge)}</dd></>)}
                {quote.crossDistrict && (<><dt>{t('ship.cross')}</dt><dd>{money(quote.surcharge)}</dd></>)}
                {quote.insurance > 0 && (<><dt>{t('field.insurance')}</dt><dd>{money(quote.insurance)}</dd></>)}
              </dl>
            )}
            {f.sender_district && f.recipient_district && (
              <p className="small muted">{districtName(f.sender_district, lang)} → {districtName(f.recipient_district, lang)}</p>
            )}
            <div className="field-label" id="pay-label">{t('field.payment')}</div>
            <div className="seg" role="radiogroup" aria-labelledby="pay-label">
              {PAYMENT_METHODS.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={f.payment_method === m} className={`seg-btn ${f.payment_method === m ? 'on' : ''}`} onClick={() => set('payment_method')(m)}>
                  {m === 'prepaid' ? <CreditCard size={15} aria-hidden="true" /> : <Banknote size={15} aria-hidden="true" />} {t(`pay.when.${m}`)}
                </button>
              ))}
            </div>
            {f.payment_method === 'prepaid' ? (
              <>
                <div className="pay-grid" role="radiogroup" aria-label={t('pay.channelLabel')}>
                  {PAYMENT_CHANNELS.map((c) => {
                    const Icon = CHANNEL_ICON[c];
                    return (
                      <button key={c} type="button" role="radio" aria-checked={f.payment_channel === c} className={`pay-opt ${f.payment_channel === c ? 'on' : ''}`} onClick={() => set('payment_channel')(c)}>
                        <Icon size={17} aria-hidden="true" />
                        <span>{t(`pay.${c}`)}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="small muted">{t(`payHint.${f.payment_channel}`)}</p>
              </>
            ) : (
              <p className="small muted">{t('ship.codHint')}</p>
            )}
            {(errors.payment_method || errors.payment_channel) && <p className="field-error">{fieldError(t, errors.payment_method || errors.payment_channel)}</p>}
            <button className="btn primary block lg" type="submit" disabled={busy}>{busy ? t('common.wait') : t('ship.confirm')}</button>
            <p className="small muted">{t('ship.cancelHint')}</p>
          </div>
          <div className="card dark-card">
            <div className="row gap"><Ban size={16} /> <strong>{t('ship.prohibited')}</strong></div>
            <p className="small">{t('ship.prohibitedList')}</p>
          </div>
        </aside>
      </form>

      {picker && (
        <Modal title={t('book.pick')} onClose={() => setPicker(null)}>
          {book.length === 0 ? (
            <Empty text={t('book.empty')}><Link to="/addresses">{t('book.manage')}</Link></Empty>
          ) : (
            <div className="stack">
              {book.map((a) => (
                <button
                  type="button"
                  key={a.address_id}
                  className="address-pick"
                  onClick={() => {
                    setF((x) => ({ ...x, ...fill(picker, a) }));
                    clearErrors(['name', 'phone', 'district', 'address'].map((k) => `${picker}_${k}`));
                    setPicker(null);
                  }}
                >
                  <div className="row-between">
                    <strong>{a.contact_name}</strong>
                    <span className="small">{a.tag && <span className="tag">{a.tag}</span>} {a.is_default && <span className="tag accent">{t('book.default')}</span>}</span>
                  </div>
                  <div className="small">{fmtPhone(a.phone)}</div>
                  <div className="small muted">{a.detail_address}, {districtName(a.district, lang)}</div>
                </button>
              ))}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

const fill = (p, a) =>
  a.contact_name
    ? { [`${p}_name`]: a.contact_name, [`${p}_phone`]: a.phone, [`${p}_district`]: a.district, [`${p}_address`]: a.detail_address }
    : {};
