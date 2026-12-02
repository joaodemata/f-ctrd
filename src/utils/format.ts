// Formateadores de presentacion. Las fechas del backend llegan en UTC y se muestran en hora local

import { memoByLanguage, t } from '../i18n/language';

// Formateadores por idioma (la app se vuelve a montar al cambiarlo)
const format = memoByLanguage((locale) => ({
  dateTime: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }),
  // Fechas sin hora (ej: periodos de Google Trends): se guardan a medianoche UTC y se muestran en UTC para no correr el dia
  date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }),
  price: new Intl.NumberFormat(locale, { maximumFractionDigits: 8 }),
  percent: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }),
  // Montos en dolares del portfolio: siempre dos decimales
  money: new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  // Multiplos de R del backtest: hasta dos decimales
  r: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
  signedPercent: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2, signDisplay: 'exceptZero' }),
  relative: new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }),
}));

// time.Time cero de Go, se trata como "sin fecha"
const GO_ZERO_TIME_PREFIX = '0001-01-01';

export function parseApiDate(value: string | null | undefined): Date | null {
  if (!value || value.startsWith(GO_ZERO_TIME_PREFIX)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value: string | null | undefined): string {
  const date = parseApiDate(value);
  return date ? format().dateTime.format(date) : '—';
}

// Tiempo transcurrido corto ("hace 5 minutos"); pasada una semana muestra la fecha completa
export function formatRelativeTime(value: string | null | undefined, now: Date = new Date()): string {
  const date = parseApiDate(value);
  if (!date) return '—';
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  const relative = format().relative;
  if (abs < 60) return relative.format(0, 'second');
  if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute');
  if (abs < 86400) return relative.format(Math.round(seconds / 3600), 'hour');
  if (abs < 7 * 86400) return relative.format(Math.round(seconds / 86400), 'day');
  return format().dateTime.format(date);
}

export function formatDate(value: string | null | undefined): string {
  const date = parseApiDate(value);
  return date ? format().date.format(date) : '—';
}

export function formatPrice(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `$${format().price.format(value)}`;
}

// Cantidad de un activo (hasta 8 decimales, sin simbolo)
export function formatQuantity(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : format().price.format(value);
}

// Monto en dolares con dos decimales (ej: "$1,234.50", "-$12.00")
export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${value < 0 ? '-' : ''}$${format().money.format(Math.abs(value))}`;
}

// Ganancia o perdida con signo (ej: "+$12.30", "-$4.00")
export function formatSignedMoney(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return value > 0 ? `+${formatMoney(value)}` : formatMoney(value);
}

// ROI como fraccion (0.123 -> "+12.3%")
export function formatSignedPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : format().signedPercent.format(value);
}

// Tono de un resultado para data-tone en styles.css
export function pnlTone(value: number | null | undefined): 'up' | 'down' | undefined {
  if (value === null || value === undefined || value === 0) return undefined;
  return value > 0 ? 'up' : 'down';
}

export function formatProbability(value: number | undefined): string {
  if (value === undefined) return '';
  // El backend puede guardar 0.65 o 65; se normaliza a fraccion
  return format().percent.format(value > 1 ? value / 100 : value);
}

// Tiempo restante hasta una fecha, en texto corto (ej: "3d 4h", "45m", "vencida" / "expired")
export function formatTimeLeft(value: string | null | undefined, now: Date = new Date()): string {
  const date = parseApiDate(value);
  if (!date) return '—';
  const diffMs = date.getTime() - now.getTime();
  if (diffMs <= 0) return t('vencida', 'expired');
  return formatDuration(Math.floor(diffMs / 60_000));
}

// Duracion en minutos como texto corto (ej: "3d 4h", "2h 30m", "45m")
export function formatDuration(totalMinutes: number): string {
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

// El search del backend se usa como regex de Mongo; se escapa para que el texto sea literal
export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Multiplo de R con signo (ej: "+1.25R", "-1R"); el backtest mide los resultados en riesgos
export function formatR(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const text = format().r.format(Math.abs(value));
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}${text}R`;
}

// Porcentaje que C-TRD ya manda en % (1.5 = 1.5%), con signo
export function formatSignedPercentUnits(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : formatSignedPercent(value / 100);
}

// Fraccion de 0 a 1 como porcentaje sin signo (ej: tasa de acierto 0.55 -> "55%")
export function formatPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : format().percent.format(value);
}

// Tamano de archivo legible (ej: "1.2 MB", "830 KB")
export function formatBytes(bytes: number): string {
  if (bytes >= 1 << 20) return `${(bytes / (1 << 20)).toFixed(1)} MB`;
  if (bytes >= 1 << 10) return `${Math.round(bytes / (1 << 10))} KB`;
  return `${bytes} B`;
}
