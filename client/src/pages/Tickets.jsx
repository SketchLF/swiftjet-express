import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useLang } from '../i18n.jsx';
import { PageHead, Empty, Spinner } from '../components/ui.jsx';
import { fmtDateTime } from '../format.js';

export default function Tickets() {
  const { t, lang } = useLang();
  const [list, setList] = useState(null);
  useEffect(() => {
    api.get('/tickets/mine').then((r) => setList(r.tickets));
  }, []);
  return (
    <div className="page">
      <PageHead eyebrow={t('tk.eyebrow')} title={t('tk.title')} desc={t('tk.desc')} />
      {!list ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty text={t('tk.empty')} />
      ) : (
        <div className="stack">
          {list.map((tk) => (
            <div key={tk.ticket_id} className="card ticket">
              <div className="row-between">
                <div>
                  <span className="mono strong">{tk.ticket_id}</span> · {t(`ticketCat.${tk.category}`)} ·{' '}
                  <Link className="mono" to={`/parcel/${tk.tracking_number}`}>{tk.tracking_number}</Link>
                </div>
                <span className={`badge t-${tk.status}`}>{t(`ticketStatus.${tk.status}`)}</span>
              </div>
              <p>{tk.description}</p>
              {tk.resolution && <div className="reply"><strong>{t('tk.reply')}:</strong> {tk.resolution}</div>}
              <div className="small muted">{t('tk.opened')} {fmtDateTime(tk.created_at, lang)} · {t('tk.updated')} {fmtDateTime(tk.updated_at, lang)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
