import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, ChevronDown, ChevronUp, SearchX, MapPin } from 'lucide-react';
import { api } from '../api.js';
import { useLang, errorText } from '../i18n.jsx';
import { useAuth } from '../auth.jsx';
import { StatusBadge, Spinner, Alert } from '../components/ui.jsx';
import { Timeline, Progress } from '../components/Timeline.jsx';
import { fmtDateTime, districtName, serviceName, prettyTn, regionName } from '../format.js';

export default function Tracking() {
  const { t } = useLang();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const [input, setInput] = useState(q);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState(null);
  const [ms, setMs] = useState(null);

  useEffect(() => {
    setInput(q);
    if (!q.trim()) {
      setResults(null);
      return;
    }
    setLoading(true);
    setErr(null);
    const started = performance.now();
    api
      .get(`/track?q=${encodeURIComponent(q)}`)
      .then((r) => {
        setResults(r.results);
        setMs(Math.round(performance.now() - started));
      })
      .catch(setErr)
      .finally(() => setLoading(false));
  }, [q]);

  return (
    <div className="page narrow">
      <div className="center-head">
        <div className="eyebrow">{t('trk.eyebrow')}</div>
        <h1>{t('trk.title')}</h1>
        <p className="muted">{t('trk.desc')}</p>
      </div>
      <form
        className="track-form card"
        onSubmit={(e) => {
          e.preventDefault();
          setParams(input.trim() ? { q: input.trim() } : {});
        }}
      >
        <Search size={18} className="muted" />
        <textarea rows={1} value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('trk.placeholder')} aria-label={t('trk.label')}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form.requestSubmit();
            }
          }}
        />
        <button className="btn primary" type="submit">{t('trk.track')}</button>
      </form>
      <div className="small muted sample-line">
        {t('trk.sample')}{' '}
        <button type="button" className="linklike" onClick={() => setParams({ q: 'SJ8823449102' })}>SJ8823449102</button>
        {' · '}
        <button type="button" className="linklike" onClick={() => setParams({ q: 'SJ8823449102, SJ7731025584, SJ3990135055' })}>{t('trk.sampleBatch')}</button>
      </div>

      {loading && <Spinner />}
      <Alert>{err && errorText(t, err)}</Alert>
      {results && !loading && (
        <>
          {ms !== null && results.length > 0 && <div className="small muted right">{t('trk.resultCount', { n: results.length, ms })}</div>}
          <div className="stack">
            {results.map((r) => (r.result === 'found' ? <ParcelCard key={r.query} p={r.parcel} single={results.length === 1} /> : <NotFoundCard key={r.query} r={r} />))}
          </div>
        </>
      )}
    </div>
  );
}

function NotFoundCard({ r }) {
  const { t } = useLang();
  return (
    <div className="card notfound">
      <SearchX size={22} />
      <div>
        <div className="mono strong">{r.query}</div>
        <div className="muted small">{r.result === 'invalid' ? t('trk.invalid') : t('trk.notFound')}</div>
      </div>
    </div>
  );
}

function ParcelCard({ p, single }) {
  const { t, lang } = useLang();
  const { user } = useAuth();
  const [open, setOpen] = useState(single);
  const latest = p.latest;
  const done = p.status === 'delivered';
  return (
    <div className="card parcel-card">
      <div className="parcel-top">
        <div>
          <div className="mono tn">{prettyTn(p.tracking_number)}</div>
          <div className="muted small">{serviceName(p.service, lang)} · {t(`item.${p.item_type}`)} · {p.weight} kg</div>
        </div>
        <StatusBadge status={p.status} />
      </div>
      <div className="route-line">
        <span><MapPin size={14} /> {districtName(p.from.district, lang)} <span className="muted small">{regionName(p.from.city, lang)}</span></span>
        <span className="route-dash" />
        <span><MapPin size={14} /> {districtName(p.to.district, lang)} <span className="muted small">{regionName(p.to.city, lang)}</span></span>
      </div>
      <Progress status={p.status} previous={p.timeline.at(-2)?.status_node} />
      <div className="parcel-facts">
        <div>
          <div className="label">{t('trk.latest')}</div>
          <div>{latest ? `${t(`event.${latest.status_node}`)} · ${lang === 'zh' ? latest.location_zh || latest.location : latest.location}` : '—'}</div>
          <div className="muted small">{fmtDateTime(latest?.timestamp, lang)}</div>
        </div>
        <div>
          <div className="label">{done ? t('trk.deliveredAt') : t('trk.eta')}</div>
          <div>{done ? fmtDateTime(p.delivered_at, lang) : p.estimated_delivery ? fmtDateTime(p.estimated_delivery, lang) : '—'}</div>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />} {t('trk.timeline')}
        </button>
      </div>
      {open && (
        <div className="parcel-more">
          <Timeline logs={p.timeline} />
          <p className="small muted privacy-note">
            {t('trk.privacy')} {user ? <Link to={`/parcel/${p.tracking_number}`}>{t('trk.fullDetail')}</Link> : <Link to="/login">{t('trk.signInFull')}</Link>}
          </p>
        </div>
      )}
    </div>
  );
}
