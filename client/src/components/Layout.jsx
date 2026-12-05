import { NavLink, Link, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, Zap } from 'lucide-react';
import { useAuth, HOME_FOR_ROLE } from '../auth.jsx';
import { useLang } from '../i18n.jsx';
import { Toaster } from './ui.jsx';

const NAV = {
  guest: [['/', 'nav.home'], ['/tracking', 'nav.track']],
  shipper: [['/tracking', 'nav.track'], ['/ship/new', 'nav.ship'], ['/shipments', 'nav.shipments'], ['/addresses', 'nav.addresses'], ['/tickets', 'nav.tickets']],
  recipient: [['/tracking', 'nav.track'], ['/inbox', 'nav.inbox'], ['/tickets', 'nav.tickets']],
  driver: [['/tracking', 'nav.track'], ['/driver', 'nav.workbench']],
  admin: [['/tracking', 'nav.track'], ['/admin', 'nav.console']],
};

export function LangToggle() {
  const { lang, setLang } = useLang();
  return (
    <div className="lang-toggle" role="group" aria-label="Language">
      <button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
      <button type="button" className={lang === 'zh' ? 'on' : ''} onClick={() => setLang('zh')}>繁</button>
    </div>
  );
}

export function Brand() {
  const { t } = useLang();
  return (
    <Link to="/" className="brand" aria-label="SwiftJet Express">
      {/* The name is hidden on small phones when signed in (see styles.css), so the link keeps an aria-label. */}
      <span className="brand-mark"><Zap size={18} strokeWidth={2.5} /></span>
      <span>
        <span className="brand-name">SwiftJet Express</span>
        <span className="brand-sub">{t('brand.sub')}</span>
      </span>
    </Link>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { t } = useLang();
  const nav = useNavigate();
  const items = NAV[user?.role || 'guest'];

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
          <nav className="mainnav">
            {items.map(([to, key]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
                {t(key)}
              </NavLink>
            ))}
          </nav>
          <div className="topbar-right">
            <LangToggle />
            {user ? (
              <>
                <Link to={HOME_FOR_ROLE[user.role]} className="whoami" title={user.phone}>
                  <span className={`role-dot r-${user.role}`} />
                  <span className="whoami-name">{user.name}</span>
                  <span className="whoami-role">{t(`role.${user.role}`)}</span>
                </Link>
                <button
                  type="button"
                  className="btn ghost sm"
                  aria-label={t('nav.logout')}
                  title={t('nav.logout')}
                  onClick={() => {
                    logout();
                    nav('/');
                  }}
                >
                  <LogOut size={16} /> <span className="hide-sm">{t('nav.logout')}</span>
                </button>
              </>
            ) : (
              <Link to="/login" className="btn dark sm">{t('nav.login')}</Link>
            )}
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="footer">
        <div className="footer-inner">
          <div>
            <Brand />
            <p className="muted small">{t('footer.tagline')}</p>
          </div>
          <div className="small muted">
            <div>{t('footer.hotline')}</div>
            <div>{t('footer.note')}</div>
          </div>
        </div>
      </footer>
      <Toaster />
    </div>
  );
}
