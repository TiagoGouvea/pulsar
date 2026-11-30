import React, { useId, useState } from 'react';
import clsx from 'clsx';
import type { InsightCard as InsightCardData } from '@features/insights/useInsights';
import { InsightMiniChart } from './InsightMiniChart';
import { MaterialIcon, MaterialIconName } from '@components/ui/MaterialIcon';

/**
 * One dashboard insight card (design reference: `design/dashboard_insights`
 * and `design/dashboard_dia_14_primeira_correla_o`).
 *
 * The face keeps only the category chips and one simple sentence, so any
 * person can read it without statistical training (human review of the stage
 * 3 candidates). The period, the sample sizes, every number used by the
 * calculation, the day filters, the health limitation caution and the mini
 * chart of the real series stay one tap away, behind the "Entender a análise"
 * toggle (touch target >= 44px).
 */

const KIND_ICON: Record<InsightCardData['insight']['kind'], MaterialIconName> = {
  dayPortrait: 'today',
  dayComparison: 'swap_horiz',
  booleanPresence: 'check_circle',
  ordinalDistribution: 'pie_chart',
  trend: 'trending_up',
  association: 'compare_arrows'
};

const KIND_TONE: Record<InsightCardData['insight']['kind'], string> = {
  dayPortrait: 'text-secondary',
  dayComparison: 'text-secondary',
  booleanPresence: 'text-secondary',
  ordinalDistribution: 'text-secondary',
  trend: 'text-tertiary',
  association: 'text-primary'
};

const HEADLINE_CLASS: Record<InsightCardData['insight']['kind'], string> = {
  dayPortrait: 'font-body-md text-body-md',
  dayComparison: 'font-body-md text-body-md',
  booleanPresence: 'font-body-md text-body-md',
  ordinalDistribution: 'font-body-md text-body-md',
  trend: 'font-body-lg text-body-lg',
  association: 'font-headline-md text-headline-md'
};

function trendIcon(card: InsightCardData): MaterialIconName {
  if (card.insight.kind === 'trend' && card.insight.difference < 0) {
    return 'trending_down';
  }
  return 'trending_up';
}

interface InsightCardProps {
  card: InsightCardData;
  liked?: boolean;
  pending?: boolean;
  disabled?: boolean;
  failed?: boolean;
  onLike?: () => void;
  onDislike?: () => void;
}

export const InsightCard: React.FC<InsightCardProps> = ({ card, liked = false, pending = false, disabled = false, failed = false, onLike, onDislike }) => {
  const { insight, description, chart } = card;
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const detailId = useId();
  const icon = insight.kind === 'trend' ? trendIcon(card) : KIND_ICON[insight.kind];
  const tone = KIND_TONE[insight.kind];

  return (
    <article className="p-space-lg rounded-lg bg-surface-container-lowest shadow-sm flex flex-col gap-space-sm">
      <div className="flex items-center gap-2 min-w-0 flex-wrap">
        <span
          className={clsx(
            'flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container font-label-md text-label-md font-semibold',
            tone
          )}
        >
          <MaterialIcon name={icon} size={16} />
          {description.category}
        </span>
        {description.sigil && (
          <span className="px-2 py-0.5 rounded-full bg-surface-container-high font-label-code text-label-code uppercase tracking-wider text-on-surface-variant truncate">
            {description.sigil}
          </span>
        )}
      </div>

      <p className={clsx('text-on-surface leading-snug', HEADLINE_CLASS[insight.kind])}>
        {description.headline}
      </p>

      <button
        type="button"
        className="self-start min-h-[44px] min-w-[44px] flex items-center gap-1 px-3 rounded-full font-label-lg text-label-lg text-primary hover:bg-surface-container-low active:scale-95 transition-all"
        aria-expanded={isDetailOpen}
        aria-controls={detailId}
        onClick={() => setIsDetailOpen((open) => !open)}
      >
        <MaterialIcon name="info" size={16} />
        <span>Entender a análise</span>
        <MaterialIcon name={isDetailOpen ? 'expand_more' : 'chevron_right'} size={16} />
      </button>

      {(onLike || onDislike) && (
        <div className="flex items-center gap-2 flex-wrap">
          {onLike && <button type="button" className={clsx('min-h-[44px] min-w-[44px] px-3 rounded-full disabled:opacity-60', liked ? 'bg-primary text-on-primary' : 'text-primary hover:bg-surface-container-low')} aria-label={`Curtir: ${description.headline}`} aria-pressed={liked} aria-busy={pending} disabled={disabled || pending || liked} onClick={onLike}>
            <MaterialIcon name="thumb_up" size={20} />
          </button>}
          {onDislike && <button type="button" className="min-h-[44px] min-w-[44px] px-3 rounded-full text-primary hover:bg-surface-container-low disabled:opacity-60" aria-label={`Dispensar: ${description.headline}`} aria-pressed={false} aria-busy={pending} disabled={disabled || pending} onClick={onDislike}>
            <MaterialIcon name="thumb_down" size={20} />
          </button>}
          {pending && <span role="status" className="text-body-sm text-on-surface-variant">Salvando…</span>}
          {failed && <span role="alert" className="text-body-sm text-error">Não foi possível salvar.</span>}
        </div>
      )}

      {isDetailOpen && (
        <div
          id={detailId}
          className="rounded-lg bg-surface-container-low p-space-md flex flex-col gap-space-sm"
        >
          {description.metric && (
            <span
              className={clsx(
                'self-start px-2 py-0.5 rounded-full bg-surface-container-highest font-label-code text-label-code font-semibold',
                tone
              )}
            >
              {description.metric}
            </span>
          )}

          <ul className="flex flex-col gap-1">
            {description.detail.map((line, index) => (
              <li
                key={`${line.label}-${index}`}
                className="flex items-baseline justify-between gap-space-sm font-body-sm text-body-sm"
              >
                <span className="text-on-surface-variant min-w-0">{line.label}</span>
                <span className="text-on-surface text-right font-medium shrink-0">{line.value}</span>
              </li>
            ))}
          </ul>

          {chart && <InsightMiniChart chart={chart} />}

          {description.filtro && (
            <p className="font-body-sm text-body-sm text-on-surface-variant leading-snug">
              <span className="font-semibold text-on-surface">Filtro:</span> {description.filtro}
            </p>
          )}

          <div className="flex items-center gap-1 text-on-surface-variant font-label-code text-label-code">
            <MaterialIcon name="dataset" size={14} />
            <span>{description.basis}</span>
          </div>
          {description.limitation && (
            <p className="font-body-sm text-body-sm text-outline italic">{description.limitation}</p>
          )}
          {description.ressalva && (
            <p className="font-body-sm text-body-sm text-outline italic">{description.ressalva}</p>
          )}
        </div>
      )}
    </article>
  );
};

export default InsightCard;