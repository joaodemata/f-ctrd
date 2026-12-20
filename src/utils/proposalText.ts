import { t } from '../i18n/language';
import {
  AGENT_PROPOSAL_STATUSES,
  AGENT_PROPOSAL_TYPES,
  agentFeaturePayload,
  agentRoleLabel,
  type AgentProposal,
} from '../models/agent';
import { formatDateTime } from './format';

// Bloque de codigo Markdown con una cerca mas larga que cualquier secuencia de backticks del texto, para que un spec
// que ya trae bloques de codigo no lo corte
function codeBlock(text: string, language = ''): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}${language}\n${text}\n${fence}`;
}

// Propuesta completa en Markdown para pegarla en Claude o mandarla a otro sistema. Lo que no tiene valor no se incluye
export function proposalMarkdown(proposal: AgentProposal): string {
  const type = AGENT_PROPOSAL_TYPES.find((item) => item.tag === proposal.tagType);
  const status = AGENT_PROPOSAL_STATUSES.find((item) => item.tag === proposal.tagStatus);
  const feature = agentFeaturePayload(proposal);
  const evidence = proposal.evidence ?? [];
  const payload = proposal.payload && Object.keys(proposal.payload).length > 0 ? proposal.payload : null;

  const fields: [label: string, value: string][] = [
    ['ID', proposal.id],
    [t('Tipo', 'Type'), `${type ? t(type.label) : proposal.type || proposal.tagType} (${proposal.tagType})`],
    [t('Estado', 'Status'), status ? t(status.label) : proposal.status || proposal.tagStatus],
    [t('Propuesta por', 'Proposed by'), proposal.proposedBy ? agentRoleLabel(proposal.proposedBy) : ''],
    [t('Creada', 'Created'), formatDateTime(proposal.createdDate)],
    [t('Condicion', 'Condition'), proposal.idCondition ?? ''],
  ];

  const sections: string[] = [
    `# ${proposal.title}`,
    fields
      .filter(([, value]) => value !== '' && value !== '—')
      .map(([label, value]) => `- **${label}:** ${value}`)
      .join('\n'),
  ];
  const section = (title: string, body: string) => {
    if (body.trim()) sections.push(`## ${title}\n\n${body.trim()}`);
  };

  section(t('Por que se propone', 'Why it is proposed'), proposal.rationale);

  if (feature) {
    section(t('Que cambia', 'What changes'), feature.description);
    section(t('Beneficio', 'Benefit'), feature.benefit);
    section(t('Trabajo despues de aprobarla', 'Work after approving it'), feature.work);
    if (feature.values.length > 0) {
      section(
        t('Valores nuevos', 'New values'),
        [
          `${t('API', 'API')}: \`${feature.api || '—'}\` · ${t('parametro', 'parameter')}: \`${feature.parameter || '—'}\``,
          '',
          ...feature.values.map((item) => `- \`${item.value}\`: ${item.meaning || '—'}`),
        ].join('\n'),
      );
    }
    section(t('Notas tecnicas', 'Technical notes'), feature.technicalNotes);
  }

  section(t('Evidencia', 'Evidence'), evidence.map((item) => `- ${item}`).join('\n'));

  if (payload) section(t('Detalle (payload)', 'Detail (payload)'), codeBlock(JSON.stringify(payload, null, 2), 'json'));
  if (proposal.spec) section(t('Especificacion tecnica (CTO)', 'Technical spec (CTO)'), codeBlock(proposal.spec));

  if (proposal.reviewComment || proposal.reviewedAt) {
    section(
      t('Revision', 'Review'),
      [
        `- **${t('Fecha', 'Date')}:** ${formatDateTime(proposal.reviewedAt)}`,
        `- **${t('Motivo', 'Reason')}:** ${proposal.reviewComment || '—'}`,
      ].join('\n'),
    );
  }

  return sections.join('\n\n') + '\n';
}
