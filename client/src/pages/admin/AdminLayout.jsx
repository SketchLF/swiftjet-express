import { NavLink, Outlet } from 'react-router-dom';
import { useLang } from '../../i18n.jsx';
import { PageHead } from '../../components/ui.jsx';

const TABS = [
  ['/admin', 'ad.nav.overview', true],
  ['/admin/orders', 'ad.nav.records'],
  ['/admin/dispatch', 'ad.nav.dispatch'],
  ['/admin/transit', 'ad.nav.transit'],
  ['/admin/tickets', 'ad.nav.support'],
  ['/admin/settlement', 'ad.nav.settlement'],
  ['/admin/stations', 'ad.nav.stations'],
];

export default function AdminLayout() {
  const { t } = useLang();
  return (
    <div className="page">
      <PageHead eyebrow={t('ad.eyebrow')} title={t('ad.title')} desc={t('ad.desc')} />
      <nav className="subnav">
        {TABS.map(([to, key, end]) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => (isActive ? 'active' : '')}>{t(key)}</NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
