import { apiBaseUrl } from '../api/config';
import { CopyButton } from './CopyButton';
import { t } from '../i18n/language';

// Datos para que un sistema externo cambie el status de una condicion de webhook (POST /hook/condition). tagStatus es
// STATUS-ACTIVE o STATUS-INACTIVE; metadata es opcional y reemplaza la anterior. Cada llamada renueva el vencimiento
// del status activo (heartbeat). El idWebhook funciona como clave: C-TRD solo lo envia al dueño o al super usuario
export function ConditionHookInfo({ idWebhook }: { idWebhook: string }) {
  const activeBody = JSON.stringify({ idWebhook, tagStatus: 'STATUS-ACTIVE' });
  const inactiveBody = JSON.stringify({ idWebhook, tagStatus: 'STATUS-INACTIVE' });
  return (
    <dl className="kv kv--wide">
      <dt>{t('ID del webhook', 'Webhook ID')}</dt>
      <dd className="copy-row">
        <code>{idWebhook}</code>
        <CopyButton text={idWebhook} />
      </dd>
      <dt>Webhook</dt>
      <dd className="copy-row">
        <code>POST {apiBaseUrl}/hook/condition</code>
      </dd>
      <dt>{t('Activar', 'Activate')}</dt>
      <dd className="copy-row">
        <code>{activeBody}</code>
        <CopyButton text={activeBody} />
      </dd>
      <dt>{t('Desactivar', 'Deactivate')}</dt>
      <dd className="copy-row">
        <code>{inactiveBody}</code>
        <CopyButton text={inactiveBody} />
      </dd>
    </dl>
  );
}
