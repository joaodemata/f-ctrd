import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useHashRoute } from '../hooks/useHashRoute';
import { privilegeLabel, userDisplayName } from '../models/user';
import { NotificationBell } from './NotificationBell';
import { t } from '../i18n/language';

// Usuario de la sesion y acceso al login en la barra superior
export function SessionMenu() {
  const auth = useAuth();
  const path = useHashRoute();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  if (auth.status === 'checking') {
    return <span className="session-menu muted small">{t('Verificando sesion…', 'Checking session…')}</span>;
  }

  if (!auth.user) {
    if (path === '/login') return null;
    return (
      <a className="button button--small session-menu" href="#/login">
        {t('Iniciar sesion', 'Log in')}
      </a>
    );
  }

  const handleLogout = () => {
    setIsLoggingOut(true);
    void auth.logout().finally(() => setIsLoggingOut(false));
  };

  return (
    <div className="session-menu">
      <NotificationBell key={auth.user.id} user={auth.user} />
      {/* Perfil: sus datos para todos; el super usuario ademas su contraseña y la gestion de usuarios */}
      <a
        className="session-menu__user session-menu__user--link"
        href="#/perfil"
        aria-current={path === '/perfil' ? 'page' : undefined}
        title={
          auth.isSuperUser
            ? t('Perfil, usuarios y contraseñas', 'Profile, users and passwords')
            : `${t('Perfil', 'Profile')} · ${privilegeLabel(auth.user.tagPrivilege, auth.user.namePrivilege)}`
        }
      >
        {userDisplayName(auth.user)}
        {auth.isSuperUser && <span className="session-menu__badge">Super</span>}
      </a>
      <button type="button" className="button button--small" onClick={handleLogout} disabled={isLoggingOut}>
        {isLoggingOut ? t('Cerrando…', 'Logging out…') : t('Cerrar sesion', 'Log out')}
      </button>
    </div>
  );
}
