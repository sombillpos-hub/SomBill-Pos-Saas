import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, BarChart3, Download, Globe2, Headset, ShieldCheck, UtensilsCrossed, Zap } from 'lucide-react';
import { Logo } from '@sombill/shared-ui/Logo';
import { authConfig, supportHref } from '../config';
import { LANGS, type AuthLang } from '../i18n';
import { useInstallPrompt, useOnline } from '../useInstallPrompt';

/** The flame squircle. Uses the official logo when it exists, otherwise the "S" mark. */
function Squircle() {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(500px) rotateX(${(-y * 18).toFixed(1)}deg) rotateY(${(x * 18).toFixed(1)}deg) scale(1.05)`;
  };
  return (
    <div
      ref={ref}
      className="au-squircle"
      onPointerMove={move}
      onPointerLeave={() => ref.current && (ref.current.style.transform = '')}
      aria-hidden
    >
      {failed ? (
        <span>S</span>
      ) : (
        <img
          src="/branding/sombill-logo.jpg"
          alt="SomBill"
          className="h-full w-full rounded-[inherit] object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

function LangSwitch({ auth }: { auth: AuthLang }) {
  return (
    <div className="au-lang" role="group" aria-label={auth.t('language')}>
      <Globe2 className="h-4 w-4" aria-hidden />
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          aria-pressed={auth.lang === l.id}
          title={l.name}
          onClick={() => auth.setLang(l.id)}
        >
          {auth.lang === l.id && (
            <motion.i
              layoutId="au-lang-pill"
              className="au-lang-pill"
              transition={{ type: 'spring', stiffness: 500, damping: 36 }}
            />
          )}
          <span>{l.short}</span>
        </button>
      ))}
    </div>
  );
}

/** Ember signature for the sign-in showcase: a fanned stack of the five SomBill workspaces, drawn as mini glass screens. */
function WorkspaceFan() {
  const bars = [38, 62, 48, 80, 66, 92];
  return (
    <div className="eg-fan" aria-hidden>
      <div className="eg-fan-card" data-i="0">
        <b>Group HQ</b>
        <span className="eg-fan-orbit">
          <i />
          <i />
          <i />
        </span>
      </div>
      <div className="eg-fan-card" data-i="1">
        <b>Manager</b>
        <span className="eg-fan-bars">
          {bars.map((h, i) => (
            <i key={i} style={{ height: `${h}%` }} />
          ))}
        </span>
      </div>
      <div className="eg-fan-card" data-i="2">
        <b>Cashier</b>
        <span className="eg-fan-receipt">
          <i />
          <i />
          <i />
          <em>$29.40</em>
        </span>
      </div>
      <div className="eg-fan-card" data-i="3">
        <b>Waiter</b>
        <span className="eg-fan-radar" />
      </div>
      <div className="eg-fan-card" data-i="4">
        <b>Kitchen</b>
        <span className="eg-fan-chit">#106 · 2m</span>
      </div>
    </div>
  );
}

/** Two-column glass card on the obsidian backdrop. The form panel is passed as children. */
export function AuthFrame({ auth, children }: { auth: AuthLang; children: ReactNode }) {
  const { t, lang, dir } = auth;
  const { canInstall, install } = useInstallPrompt();
  const online = useOnline();
  const features = [
    { Icon: Zap, title: t('f1t'), text: t('f1d') },
    { Icon: ShieldCheck, title: t('f2t'), text: t('f2d') },
    { Icon: BarChart3, title: t('f3t'), text: t('f3d') },
  ];
  return (
    <div className="auth-viewport" dir={dir} lang={lang}>
      <div className="auth-master-card">
        <aside className="au-showcase">
          <div className="au-dots" aria-hidden />
          <div className="au-orbit-stage" aria-hidden>
            <span className="au-orbit-glow" />
            <span className="au-orbit-ring au-orbit-ring--lg" />
            <span className="au-orbit-ring au-orbit-ring--sm" />
          </div>
          <Squircle />
          <WorkspaceFan />
          <span className="eg-auth-horizon" aria-hidden />
          <div className="au-showcase-copy">
            <p className="au-product">
              SomBill <span>POS</span>
            </p>
            <i className="au-rule" aria-hidden />
            <h2>{t('showcaseTagline')}</h2>
            <p>{t('showcaseBody')}</p>
            <div className="au-role-pills" aria-label="Supported workspaces">
              <span>Manager</span>
              <span>Cashier</span>
              <span>Waiter</span>
              <span>Group HQ</span>
              <span>Kitchen</span>
            </div>
          </div>
          <ul className="au-features">
            {features.map(({ Icon, title, text }) => (
              <li key={title}>
                <span className="au-feat-icon" aria-hidden>
                  <Icon className="h-4 w-4" />
                </span>
                <b>{title}</b>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </aside>

        <section className="au-panel">
          <div className="au-bar">
            <div className="au-bar-left">
              <a href="/" className="au-back-home">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                <span>sombill.com</span>
              </a>
              {canInstall && (
                <button type="button" className="au-install" onClick={() => void install()}>
                  <Download className="h-4 w-4" aria-hidden /> {t('install')}
                </button>
              )}
            </div>
            <LangSwitch auth={auth} />
          </div>
          <div className="au-logo au-logo-mobile-only">
            <Logo className="h-10" />
          </div>
          {children}
          <div className="au-help">
            <span className="au-help-icon" aria-hidden>
              <Headset className="h-5 w-5" />
            </span>
            <p>
              <b>{t('helpTitle')}</b>
              <span>{t('helpText')}</span>
            </p>
            <a href={supportHref()} target="_blank" rel="noopener noreferrer">
              {t('contact')}
            </a>
          </div>
        </section>
      </div>

      <footer className="au-foot">
        {authConfig.publicMenuUrl && (
          <a className="au-menu-link" href={authConfig.publicMenuUrl} target="_blank" rel="noopener noreferrer">
            <UtensilsCrossed className="h-4 w-4" aria-hidden /> {t('menu')}
          </a>
        )}
        <p>
          {t('copyright')}
          <span className="au-status" data-online={online} role="status">
            <i aria-hidden /> {online ? t('online') : t('offline')}
          </span>
        </p>
      </footer>
    </div>
  );
}
