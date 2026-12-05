import { CopyButton } from './CopyButton';
import { t } from '../i18n/language';

// Codigo Pine de una condicion de webhook, plegado para no agrandar la fila. Nada si C-TRD no lo envio (no es el dueño
// ni el super usuario, o la condicion no tiene codigo)
export function ConditionPineCode({ pineCode }: { pineCode?: string }) {
  if (!pineCode) return null;
  return (
    <details className="pine-code">
      <summary>{t('Codigo Pine', 'Pine code')}</summary>
      <div className="copy-row">
        <CopyButton text={pineCode} />
      </div>
      <pre className="code-block">{pineCode}</pre>
    </details>
  );
}
