import { Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import { useAuth, HOME_FOR_ROLE } from './auth.jsx';
import { useLang } from './i18n.jsx';
import Layout from './components/Layout.jsx';
import { Spinner } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Tracking from './pages/Tracking.jsx';
import ParcelDetail from './pages/ParcelDetail.jsx';
import Waybill from './pages/Waybill.jsx';
import Tickets from './pages/Tickets.jsx';
import CreateShipment from './pages/shipper/CreateShipment.jsx';
import Shipments from './pages/shipper/Shipments.jsx';
import AddressBook from './pages/shipper/AddressBook.jsx';
import Inbox from './pages/recipient/Inbox.jsx';
import Workbench from './pages/driver/Workbench.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import Overview from './pages/admin/Overview.jsx';
import Records from './pages/admin/Records.jsx';
import Dispatch from './pages/admin/Dispatch.jsx';
import Transit from './pages/admin/Transit.jsx';
import Support from './pages/admin/Support.jsx';
import Settlement from './pages/admin/Settlement.jsx';
import Stations from './pages/admin/Stations.jsx';

/** Route guard: sign-in required, and optionally a specific role (RBAC on the client side). */
function Guard({ roles, children }) {
  const { user, ready } = useAuth();
  const { t } = useLang();
  const loc = useLocation();
  if (!ready) return <Spinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (roles && !roles.includes(user.role)) {
    return (
      <div className="page narrow center-block">
        <h1>{t('guard.wrongTitle')}</h1>
        <p className="muted">{t('guard.wrongDesc', { role: t(`role.${user.role}`) })}</p>
        <Link className="btn primary" to={HOME_FOR_ROLE[user.role]}>{t('guard.back')}</Link>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/waybill/:tn" element={<Guard roles={['shipper', 'admin']}><Waybill /></Guard>} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<Login />} />
        <Route path="tracking" element={<Tracking />} />
        <Route path="parcel/:tn" element={<Guard><ParcelDetail /></Guard>} />
        <Route path="tickets" element={<Guard roles={['shipper', 'recipient']}><Tickets /></Guard>} />

        <Route path="ship/new" element={<Guard roles={['shipper']}><CreateShipment /></Guard>} />
        <Route path="shipments" element={<Guard roles={['shipper']}><Shipments /></Guard>} />
        <Route path="addresses" element={<Guard roles={['shipper']}><AddressBook /></Guard>} />

        <Route path="inbox" element={<Guard roles={['recipient']}><Inbox /></Guard>} />
        <Route path="driver" element={<Guard roles={['driver']}><Workbench /></Guard>} />

        <Route path="admin" element={<Guard roles={['admin']}><AdminLayout /></Guard>}>
          <Route index element={<Overview />} />
          <Route path="orders" element={<Records />} />
          <Route path="dispatch" element={<Dispatch />} />
          <Route path="transit" element={<Transit />} />
          <Route path="tickets" element={<Support />} />
          <Route path="settlement" element={<Settlement />} />
          <Route path="stations" element={<Stations />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

function NotFound() {
  const { t } = useLang();
  return (
    <div className="page narrow center-block">
      <h1>404</h1>
      <p className="muted">{t('common.pageNotFound')}</p>
      <Link className="btn primary" to="/">{t('nav.home')}</Link>
    </div>
  );
}
