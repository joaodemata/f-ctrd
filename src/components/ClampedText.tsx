import { useState } from 'react';
import { t } from '../i18n/language';

// Desde aqui un mensaje se pliega. Los avisos de oportunidades caben enteros; el memo semanal de la empresa de agentes
// (hasta 4096 caracteres) no
const MAX_CHARS = 500;
const MAX_LINES = 12;

// Texto plano con sus saltos de linea; uno largo sale plegado a unas lineas con un boton para verlo entero
export function ClampedText({ text, className }: { text: string; className: string }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = text.length > MAX_CHARS || text.split('\n').length > MAX_LINES;

  return (
    <>
      <p className={isLong && !expanded ? `${className} clamped-text` : className}>{text}</p>
      {isLong && (
        <button
          type="button"
          className="link-button small clamped-text__toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? t('Ver menos', 'Show less') : t('Ver completo', 'Show all')}
        </button>
      )}
    </>
  );
}
