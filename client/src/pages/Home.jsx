import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Package, Inbox, Truck, LayoutDashboard, ShieldCheck, Languages, Timer, ArrowRight } from 'lucide-react';
import { useLang } from '../i18n.jsx';
import { useAuth, HOME_FOR_ROLE } from '../auth.jsx';
import { MAIN_STEPS } from '../format.js';

const ROLES = [
  { key: 'shipper', icon: Package },
  { key: 'recipient', icon: Inbox },
  { key: 'driver', icon: Truck },
  { key: 'admin', icon: LayoutDashboard },
];

export default function Home() {
  const { t } = useLang();
  const { user } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');

  return (
    <>
      <section className="hero">
        <div className="hero-inner">
          <div className="hero-copy">
            <div className="eyebrow light">{t('home.eyebrow')}</div>
            <h1>
              {t('home.title1')}
              <br />
              <span className="accent-text">{t('home.title2')}</span>
            </h1>
            <p className="hero-lead">{t('home.lead')}</p>
            <form
              className="hero-track"
              onSubmit={(e) => {
                e.preventDefault();
                nav(`/tracking?q=${encodeURIComponent(q)}`);
              }}
            >
              <Search size={18} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('trk.placeholderShort')} aria-label={t('trk.label')} />
              <button className="btn primary" type="submit">{t('trk.track')}</button>
            </form>
            <div className="hero-sample">
              {t('trk.sample')}{' '}
              <button type="button" className="linklike light" onClick={() => nav('/tracking?q=SJ8823449102')}>SJ8823449102</button>
            </div>
          </div>
          <div className="hero-card">
            <div className="hero-card-title">{t('home.cardTitle')}</div>
            {ROLES.map(({ key, icon: Icon }) => (
              <Link key={key} to={user ? HOME_FOR_ROLE[user.role] : `/login?role=${key}`} className="role-row">
                <span className={`role-icon r-${key}`}><Icon size={18} /></span>
                <span>
                  <strong>{t(`role.${key}`)}</strong>
                  <span className="muted small block">{t(`home.role.${key}`)}</span>
                </span>
                <ArrowRight size={16} className="role-arrow" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="page">
        <div className="section-title">
          <div className="eyebrow">{t('home.flowEyebrow')}</div>
          <h2>{t('home.flowTitle')}</h2>
        </div>
        <ol className="flow">
          {MAIN_STEPS.map((s, i) => (
            <li key={s}>
              <span className="flow-n">{i + 1}</span>
              <strong>{t(`status.${s}`)}</strong>
              <span className="muted small">{t(`home.flow.${s}`)}</span>
            </li>
          ))}
        </ol>

        <div className="grid3 features">
          <div className="card">
            <ShieldCheck className="feat-icon" />
            <h3>{t('home.f1')}</h3>
            <p className="muted">{t('home.f1d')}</p>
          </div>
          <div className="card">
            <Timer className="feat-icon" />
            <h3>{t('home.f2')}</h3>
            <p className="muted">{t('home.f2d')}</p>
          </div>
          <div className="card">
            <Languages className="feat-icon" />
            <h3>{t('home.f3')}</h3>
            <p className="muted">{t('home.f3d')}</p>
          </div>
        </div>
      </section>
    </>
  );
}
