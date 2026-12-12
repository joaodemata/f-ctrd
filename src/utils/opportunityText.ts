import { t } from '../i18n/language';
import { catalogLabel } from '../models/catalog';
import {
  ConditionStatusTag,
  OPPORTUNITY_STATUSES,
  conditionsAlwaysMet,
  type Opportunity,
  type RiskManagement,
} from '../models/opportunity';
import { formatDateTime, formatPrice, formatProbability } from './format';

function riskText(items: RiskManagement[] | null): string {
  return (items ?? [])
    .map(({ targetPrice, probability }) =>
      probability === undefined ? formatPrice(targetPrice) : `${formatPrice(targetPrice)} (${formatProbability(probability)})`,
    )
    .join(', ');
}

// Resumen de una oportunidad en texto plano para compartir. Lo que no tiene valor no se incluye
export function opportunityShareText(opportunity: Opportunity): string {
  const status = OPPORTUNITY_STATUSES.find((item) => item.tag === opportunity.tagStatus);
  const conditions = opportunity.conditions ?? [];
  const allMet = conditionsAlwaysMet(opportunity.tagStatus);
  const price = (value: number | null) => (value === null ? '' : formatPrice(value));

  const fields: [label: string, value: string][] = [
    [t('Estado', 'Status'), status ? t(status.label) : opportunity.status || opportunity.tagStatus],
    ['Trigger', opportunity.trigger || opportunity.tagTrigger],
    [t('Precio de disparo', 'Trigger price'), price(opportunity.priceTriggered)],
    [t('Precio de activacion', 'Activation price'), price(opportunity.priceActiveOpportunity)],
    [t('Precio de cierre', 'Close price'), price(opportunity.priceAchieved)],
    ['Stop loss', riskText(opportunity.stopLoss)],
    ['Take profit', riskText(opportunity.takeProfit)],
    [
      t('Temporalidad', 'Timeframe'),
      catalogLabel({
        tag: opportunity.tagCandlestickTimeframe,
        name: opportunity.candlestickTimeframe || opportunity.tagCandlestickTimeframe,
      }),
    ],
    [t('Creada', 'Created'), formatDateTime(opportunity.createdDate)],
    [t('Expira', 'Expires'), formatDateTime(opportunity.expirationDate)],
    [t('Motivo de cancelacion', 'Cancel reason'), opportunity.cancelReason ?? ''],
  ];

  const lines = [
    `${opportunity.asset || opportunity.tagAsset} · ${opportunity.action || opportunity.tagAction}`,
    ...fields.filter(([, value]) => value !== '' && value !== '—').map(([label, value]) => `${label}: ${value}`),
  ];

  if (conditions.length > 0) {
    lines.push('', `${t('Condiciones', 'Conditions')}:`);
    for (const condition of conditions) {
      const met = allMet || condition.tagStatus === ConditionStatusTag.Active;
      lines.push(`${met ? '✅' : '❌'} ${condition.nameCondition}`);
    }
  }

  return lines.join('\n');
}
