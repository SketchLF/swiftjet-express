import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { api } from '../api.js';
import { useLang, errorText } from '../i18n.jsx';
import { Spinner, Alert } from '../components/ui.jsx';
import Barcode from '../components/Barcode.jsx';
import { fmtDateTime, districtName, regionName, serviceName, prettyTn, money, maskPhone, paymentLabel } from '../format.js';

/** Printable 100 × 150 mm thermal e-waybill. */
export default function Waybill() {
  const { tn } = useParams();
  const { t, lang } = useLang();
  const [o, setO] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    api.get(`/orders/${tn}`).then(setO).catch(setErr);
  }, [tn]);

  if (err) return <div className="page narrow"><Alert>{errorText(t, err)}</Alert></div>;
  if (!o) return <Spinner />;
  const station = (s) => (s ? (lang === 'zh' ? s.station_name_zh : s.station_name) : '—');

  return (
    <div className="waybill-page">
      <div className="no-print waybill-tools">
        <button className="btn primary" type="button" onClick={() => window.print()}><Printer size={16} /> {t('wb.print')}</button>
        <span className="muted small">{t('wb.hint')}</span>
      </div>
      <div className="waybill">
        <div className="wb-row wb-head">
          <div>
            <div className="wb-brand">SwiftJet Express</div>
            <div className="wb-small">{serviceName(o.service, lang)} · {t(`item.${o.item_type}`)}</div>
          </div>
          <div className="wb-code">{o.dest_station_info?.station_code || '—'}</div>
        </div>
        <div className="wb-barcode">
          <Barcode value={o.tracking_number} />
          <div className="wb-tn">{prettyTn(o.tracking_number)}</div>
        </div>
        <div className="wb-row wb-party">
          <div className="wb-tag">{t('wb.to')}</div>
          <div>
            <div className="wb-name">{o.recipient_name} · {maskPhone(o.recipient_phone)}</div>
            <div>{o.recipient_address}</div>
            <div>{districtName(o.recipient_district, lang)}, {regionName(o.recipient_city, lang)}</div>
          </div>
        </div>
        <div className="wb-row wb-party">
          <div className="wb-tag">{t('wb.from')}</div>
          <div>
            <div className="wb-name">{o.sender_name} · {maskPhone(o.sender_phone)}</div>
            <div>{o.sender_address}</div>
            <div>{districtName(o.sender_district, lang)}, {regionName(o.sender_city, lang)}</div>
          </div>
        </div>
        <div className="wb-grid">
          <div><span>{t('field.weight')}</span>{o.weight} kg</div>
          <div><span>{t('field.dimensions')}</span>{o.dimensions || '—'}</div>
          <div><span>{t('field.payment')}</span>{paymentLabel(t, o.payment_method, o.settlement?.payment_method)}</div>
          <div><span>{o.payment_method === 'cod' ? t('wb.collect') : t('field.freight')}</span>{money(o.shipping_fee)}</div>
          <div><span>{t('wb.route')}</span>{station(o.origin_station_info)} → {station(o.dest_station_info)}</div>
          <div><span>{t('detail.created')}</span>{fmtDateTime(o.created_at, lang)}</div>
        </div>
        <div className="wb-sign">
          <span>{t('wb.sign')}</span>
          <span>{t('wb.date')}</span>
        </div>
      </div>
    </div>
  );
}
