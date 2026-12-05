import { useState } from 'react';
import { useNavigate, useSearchParams, Navigate } from 'react-router-dom';
import { Package, Inbox, Truck, LayoutDashboard, KeyRound, ShieldCheck } from 'lucide-react';
import { useAuth, HOME_FOR_ROLE } from '../auth.jsx';
import { useLang, errorText } from '../i18n.jsx';
import { Field, Alert, Pills } from '../components/ui.jsx';

const ROLES = [
  { key: 'shipper', icon: Package },
  { key: 'recipient', icon: Inbox },
  { key: 'driver', icon: Truck },
  { key: 'admin', icon: LayoutDashboard },
];

// Demo accounts created by the seed script (server/db/seed.js). Password for all: demo1234
const DEMO = {
  shipper: [{ name: 'Chan Tai Man', phone: '91234567' }, { name: 'Golden Gadget Store', phone: '61234567' }],
  recipient: [{ name: 'Wong Suk Fun', phone: '92234567' }, { name: 'Cheung Ka Yan', phone: '93334444' }],
  driver: [{ name: 'Lee Mei Wai (HK Island)', phone: '95550001' }, { name: 'Ho Chi Keung (Kowloon)', phone: '95550002' }, { name: 'Aria Lam (NT)', phone: '95550003' }],
  admin: [{ name: 'Operations Admin', phone: '90000001' }],
};

export default function Login() {
  const { t } = useLang();
  const { user, signIn } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState('login');
  const [role, setRole] = useState(ROLES.some((r) => r.key === params.get('role')) ? params.get('role') : 'shipper');
  const [form, setForm] = useState({ name: '', phone: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={HOME_FOR_ROLE[user.role]} replace />;

  const canRegister = role === 'shipper' || role === 'recipient';
  const isRegister = mode === 'register' && canRegister;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setErr(null);
    const fe = {};
    if (isRegister && !form.name.trim()) fe.name = 'required';
    if (isRegister && form.password !== form.confirm) fe.confirm = 'mismatch';
    setErrors(fe);
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      const u = await signIn(isRegister ? 'register' : 'login', { role, name: form.name, phone: form.phone, password: form.password });
      const next = params.get('next');
      nav(next && next.startsWith('/') && !next.startsWith('//') ? next : HOME_FOR_ROLE[u.role], { replace: true });
    } catch (ex) {
      setErrors(ex.fields || {});
      setErr(ex);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-wrap">
        <div className="auth-side">
          <div className="auth-side-top">
            <span className="auth-badge">
              <ShieldCheck size={14} />
              <span>{t('auth.eyebrow')}</span>
            </span>
            <h1>
              {t('auth.hero1')}
              <br />
              <span className="accent-text">{t('auth.hero2')}</span>
            </h1>
            <p className="hero-lead">{t('auth.heroLead')}</p>
          </div>

          <div className="auth-consoles">
            {ROLES.map(({ key, icon: Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={role === key}
                className={`auth-console-item ${role === key ? 'active' : ''}`}
                onClick={() => {
                  if (mode === 'register' && key !== 'shipper' && key !== 'recipient') {
                    setMode('login');
                  }
                  setRole(key);
                }}
              >
                <span className={`role-icon r-${key}`}><Icon size={16} /></span>
                <span>
                  <strong>{t(`role.${key}`)}</strong>
                  <span className="small block">{t(`role.${key}.desc`)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="auth-card card">
          <div className="auth-card-top">
            <Pills
              options={[{ key: 'login', label: t('auth.loginTab') }, { key: 'register', label: t('auth.registerTab') }]}
              value={mode}
              onChange={(m) => {
                setMode(m);
                setErr(null);
                setErrors({});
                if (m === 'register' && !canRegister) setRole('shipper');
              }}
            />
          </div>

          <h2>{isRegister ? t('auth.registerTitle') : t('auth.loginTitle')}</h2>
          <p className="muted">{isRegister ? t('auth.registerDesc') : t('auth.loginDesc')}</p>

          <div className="role-grid" role="radiogroup" aria-label={t('auth.roleLabel')}>
            {ROLES.filter((r) => mode === 'login' || r.key === 'shipper' || r.key === 'recipient').map(({ key, icon: Icon }) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={role === key}
                className={`role-pick ${role === key ? 'on' : ''}`}
                onClick={() => setRole(key)}
              >
                <span className={`role-icon r-${key}`}><Icon size={16} /></span>
                <span>
                  <strong>{t(`role.${key}`)}</strong>
                  <span className="small muted block">{t(`role.${key}.desc`)}</span>
                </span>
              </button>
            ))}
          </div>

          <form onSubmit={submit} noValidate>
            {isRegister && (
              <Field label={t('field.name')} error={errors.name}>
                <input value={form.name} onChange={set('name')} autoComplete="name" />
              </Field>
            )}
            <Field label={t('field.phone')} error={errors.phone}>
              <div className="input-prefix">
                <span>+852</span>
                <input value={form.phone} onChange={set('phone')} inputMode="tel" placeholder="9123 4567" autoComplete="tel" />
              </div>
            </Field>
            <Field label={t('field.password')} error={errors.password}>
              <input
                type="password"
                value={form.password}
                onChange={set('password')}
                placeholder={t('ph.password')}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
              />
            </Field>
            {isRegister && (
              <Field label={t('field.confirm')} error={errors.confirm}>
                <input type="password" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
              </Field>
            )}
            <Alert>{err && !Object.keys(err.fields || {}).length ? errorText(t, err) : null}</Alert>
            <button className="btn primary block lg auth-submit" disabled={busy} type="submit">
              {busy ? t('common.wait') : (isRegister ? t('auth.registerCta') : t('auth.loginCta')).replace('{role}', t(`role.${role}`))}
            </button>
          </form>

          {mode === 'login' && (
            <div className="demo-box">
              <div className="demo-title"><KeyRound size={14} /> {t('auth.demoTitle')}</div>
              <div className="demo-list">
                {DEMO[role].map((d) => (
                  <button
                    key={d.phone}
                    type="button"
                    className="chip"
                    onClick={() => setForm((f) => ({ ...f, phone: d.phone, password: 'demo1234' }))}
                  >
                    {d.name} · {d.phone}
                  </button>
                ))}
              </div>
              <div className="small muted">{t('auth.demoNote')}</div>
            </div>
          )}
          {mode === 'register' && <p className="small muted auth-reg-note">{t('auth.registerNote')}</p>}
        </div>
      </div>
    </div>
  );
}