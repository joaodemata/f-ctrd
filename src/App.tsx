import { useState, type ComponentType } from 'react';
import { apiBaseUrl } from './api/config';
import { Disclaimer } from './components/Disclaimer';
import { AgentCompanyRunsPage } from './components/AgentCompanyRunsPage';
import { AgentOnDemandPage } from './components/AgentOnDemandPage';
import { AgentProposalsPage } from './components/AgentProposalsPage';
import { AgentReviewPage } from './components/AgentReviewPage';
import { AgentRunsPage } from './components/AgentRunsPage';
import { AgentThesesPage } from './components/AgentThesesPage';
import { BacktestDatasetsPage } from './components/BacktestDatasetsPage';
import { BacktestRunPage } from './components/BacktestRunPage';
import { BacktestRunsPage } from './components/BacktestRunsPage';
import { ConditionPage } from './components/ConditionPage';
import { Dashboard } from './components/Dashboard';
import { GoogleTrendsPage } from './components/GoogleTrendsPage';
import { HelpPage } from './components/HelpPage';
import { LanguageSwitch } from './components/LanguageSwitch';
import { LoginPage } from './components/LoginPage';
import { MarketBackdrop } from './components/MarketBackdrop';
import { NavBar, type NavItem } from './components/NavBar';
import { NotificationsPage } from './components/NotificationsPage';
import { ProfilePage } from './components/ProfilePage';
import { PortfolioPage } from './components/PortfolioPage';
import { RestrictedPage } from './components/RestrictedPage';
import { SeedwiseLogo } from './components/SeedwiseLogo';
import { SessionMenu } from './components/SessionMenu';
import { TriggerPage } from './components/TriggerPage';
import { TriggerVersionsPage } from './components/TriggerVersionsPage';
import { TriggersPage } from './components/TriggersPage';
import { useAuth } from './hooks/useAuth';
import { useHashRoute } from './hooks/useHashRoute';
import { canUsePortfolio } from './models/user';

interface Route extends NavItem {
  component: ComponentType;
  // Rutas de detalle: no salen en la barra y marcan como actual la ruta indicada
  navPath?: string;
  // Solo el super usuario la ve en la barra y puede abrirla (C-TRD exige su sesion en las escrituras)
  superUser?: boolean;
  // Necesita cualquier sesion (perfil)
  sessionUser?: boolean;
  // Necesita sesion de un usuario con portfolio (super usuario o generico); sale en la barra solo con esa sesion
  portfolioUser?: boolean;
  // Rutas que no salen en la barra (login)
  hidden?: boolean;
}

const ROUTES: readonly Route[] = [
  { path: '/', label: { es: 'Oportunidades', en: 'Opportunities' }, component: Dashboard },
  { path: '/portafolio', label: { es: 'Portafolio', en: 'Portfolio' }, component: PortfolioPage, portfolioUser: true },
  {
    path: '/triggers',
    label: { es: 'Triggers', en: 'Triggers' },
    description: { es: 'Triggers activos: detalle, versiones y edicion', en: 'Active triggers: details, versions and editing' },
    group: 'admin',
    section: 'strategy',
    component: TriggersPage,
    superUser: true,
  },
  {
    path: '/triggers/nuevo',
    label: { es: 'Nuevo trigger', en: 'New trigger' },
    description: { es: 'Crear la senal que abre oportunidades', en: 'Create the signal that opens opportunities' },
    group: 'admin',
    section: 'strategy',
    component: TriggerPage,
    superUser: true,
  },
  {
    path: '/triggers/versiones',
    label: { es: 'Versiones', en: 'Versions' },
    component: TriggerVersionsPage,
    navPath: '/triggers',
    superUser: true,
  },
  {
    path: '/condiciones',
    label: { es: 'Condiciones', en: 'Conditions' },
    description: { es: 'Crear condiciones y ver su ultima evaluacion', en: 'Create conditions and see their last evaluation' },
    group: 'admin',
    section: 'strategy',
    component: ConditionPage,
    superUser: true,
  },
  {
    path: '/google-trends',
    label: { es: 'Google Trends', en: 'Google Trends' },
    description: { es: 'Subir el CSV de Google Trends de un asset', en: 'Upload the Google Trends CSV of an asset' },
    group: 'admin',
    section: 'strategy',
    component: GoogleTrendsPage,
    superUser: true,
  },
  {
    path: '/backtesting',
    label: { es: 'Backtesting', en: 'Backtesting' },
    description: {
      es: 'Simular triggers sobre datos de TradingView y comparar resultados',
      en: 'Simulate triggers on TradingView data and compare results',
    },
    group: 'admin',
    section: 'backtesting',
    component: BacktestRunsPage,
    superUser: true,
  },
  {
    path: '/backtesting/datasets',
    label: { es: 'Datasets de backtest', en: 'Backtest datasets' },
    description: {
      es: 'Subir el CSV exportado de TradingView de un asset y temporalidad',
      en: 'Upload the CSV exported from TradingView for an asset and timeframe',
    },
    group: 'admin',
    section: 'backtesting',
    component: BacktestDatasetsPage,
    superUser: true,
  },
  {
    path: '/backtesting/corrida',
    label: { es: 'Corrida de backtest', en: 'Backtest run' },
    component: BacktestRunPage,
    navPath: '/backtesting',
    superUser: true,
  },
  {
    path: '/agentes/tesis',
    label: { es: 'Tesis de agentes', en: 'Agent theses' },
    description: { es: 'Cola de ideas que los agentes procesan los jueves en la noche', en: 'Queue of ideas the agents process on Thursday nights' },
    group: 'admin',
    section: 'agents',
    component: AgentThesesPage,
    superUser: true,
  },
  {
    path: '/agentes/corridas',
    label: { es: 'Corridas de agentes', en: 'Agent runs' },
    description: { es: 'Pasos, problemas y resultado de cada corrida', en: 'Steps, problems and result of each run' },
    group: 'admin',
    section: 'agents',
    component: AgentRunsPage,
    superUser: true,
  },
  {
    path: '/agentes/revision',
    label: { es: 'Revision de agentes', en: 'Agent review' },
    description: {
      es: 'Aprobar o rechazar condiciones y triggers de los agentes',
      en: 'Approve or reject the conditions and triggers of the agents',
    },
    group: 'admin',
    section: 'agents',
    component: AgentReviewPage,
    superUser: true,
  },
  {
    path: '/agentes/propuestas',
    label: { es: 'Propuestas de agentes', en: 'Agent proposals' },
    description: {
      es: 'Aprobar o rechazar assets, ajustes de condiciones, callbacks y features que proponen los agentes',
      en: 'Approve or reject the assets, condition changes, callbacks and features the agents propose',
    },
    group: 'admin',
    section: 'agents',
    component: AgentProposalsPage,
    superUser: true,
  },
  {
    path: '/agentes/empresa',
    label: { es: 'Empresa de agentes', en: 'Agents company' },
    description: {
      es: 'Memo semanal del CEO, ideas de los analistas y lo que se eligio',
      en: 'Weekly CEO memo, analyst ideas and what was chosen',
    },
    group: 'admin',
    section: 'agents',
    component: AgentCompanyRunsPage,
    superUser: true,
  },
  {
    path: '/agentes/demanda',
    label: { es: 'Corridas a demanda', en: 'On-demand runs' },
    description: {
      es: 'Correr ahora la empresa o los agentes de las tesis y dejar instrucciones a la empresa',
      en: 'Run the company or the thesis agents now and leave instructions for the company',
    },
    group: 'admin',
    section: 'agents',
    component: AgentOnDemandPage,
    superUser: true,
  },
  { path: '/ayuda', label: { es: 'Ayuda', en: 'Help' }, component: HelpPage },
  { path: '/login', label: { es: 'Iniciar sesion', en: 'Log in' }, component: LoginPage, hidden: true },
  {
    path: '/notificaciones',
    label: { es: 'Notificaciones', en: 'Notifications' },
    description: {
      es: 'Todas las notificaciones: destinatario, canal y entrega',
      en: 'Every notification: recipient, channel and delivery',
    },
    group: 'admin',
    section: 'system',
    component: NotificationsPage,
    superUser: true,
  },
  // Se abre desde el nombre del usuario en SessionMenu
  { path: '/perfil', label: { es: 'Perfil', en: 'Profile' }, component: ProfilePage, hidden: true, sessionUser: true },
];

export function App() {
  const path = useHashRoute();
  const auth = useAuth();
  // Cambiar la key vuelve a montar el logo y repite la animacion de crecimiento
  const [logoRun, setLogoRun] = useState(0);
  // Una ruta desconocida muestra las oportunidades
  const route = ROUTES.find((item) => item.path === path) ?? ROUTES[0]!;
  const hasPortfolio = canUsePortfolio(auth.user);
  const canOpen = (item: Route) =>
    (!item.superUser || auth.isSuperUser) && (!item.portfolioUser || hasPortfolio) && (!item.sessionUser || !!auth.user);
  const allowed = canOpen(route);
  const navItems = ROUTES.filter((item) => item.navPath === undefined && !item.hidden && canOpen(item));

  return (
    <>
      <MarketBackdrop />
      <header className="topbar">
        <a className="topbar__brand" href="#/" onMouseEnter={() => setLogoRun((run) => run + 1)}>
          <SeedwiseLogo key={logoRun} animated className="topbar__logo" />
          <span className="topbar__wordmark">seedwise</span>
        </a>
        <NavBar items={navItems} currentPath={route.navPath ?? route.path} />
        <span className="muted small topbar__api">API {apiBaseUrl}</span>
        <LanguageSwitch />
        <SessionMenu />
      </header>
      {allowed ? (
        <route.component key={`${route.path}:${allowed}`} />
      ) : (
        <RestrictedPage
          key={`${route.path}:${allowed}`}
          requirement={route.superUser ? 'superUser' : route.portfolioUser ? 'portfolioUser' : 'sessionUser'}
        />
      )}
      <Disclaimer />
    </>
  );
}
