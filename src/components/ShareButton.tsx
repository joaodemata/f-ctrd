import { useState } from 'react';
import { t } from '../i18n/language';
import { CopyButton } from './CopyButton';

// Comparte un texto: en pantallas tactiles abre el menu de compartir del sistema; en el resto (o si falla) lo copia
export function ShareButton({ text }: { text: string }) {
  const [useNative, setUseNative] = useState(
    () => typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches,
  );

  if (!useNative) {
    return <CopyButton text={text} label={t('Compartir', 'Share')} copiedLabel={t('Texto copiado', 'Text copied')} />;
  }

  const share = async () => {
    try {
      await navigator.share({ text });
    } catch (error) {
      // AbortError: el usuario cerro el menu sin compartir
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setUseNative(false);
    }
  };

  return (
    <button type="button" className="button button--small" onClick={share}>
      {t('Compartir', 'Share')}
    </button>
  );
}
