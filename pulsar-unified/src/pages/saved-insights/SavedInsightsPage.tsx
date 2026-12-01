import React, { useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { useFirebase } from '@lib/firebase/context';
import { useSavedInsights } from '@features/curation/useSavedInsights';
import { savedAtLabel, timelineWindowLabel } from '@features/curation/timeline';
import { snapshotHeadline, snapshotIndicatorLabels, snapshotSigil, snapshotText } from '@features/curation/history';
import type { SavedInsight } from '@features/curation/types';
import { useIndicators } from '@features/indicators/useIndicators';
import { usePrivacyMode } from '@features/privacy/store';
import { insightCategoryLabel } from '@features/insights/describe';
import { MaterialIcon } from '@components/ui/MaterialIcon';
import { HEADLINE_CLASS, KIND_ICON, KIND_TONE } from './presentation';
import type { Indicator } from '@features/indicators/types';

/**
 * Conclusões salvas: the private timeline of the liked insights (spec 6.4,
 * REQ-4-001). The design reference is `design/conclus_es_salvas`.
 *
 * Every item renders exactly the snapshot stored when the user liked the
 * insight: category, privacy-aware indicator label, sentence, metric, sample,
 * analyzed window and save date. Nothing is recomputed from the current
 * indicators or entries, so a saved conclusion survives renames, archiving
 * and deletions, and a name is never leaked after a reload or a privacy mode
 * change. Cards without a reaction and dislikes never appear here as
 * pending items.
 */

/**
 * One timeline card: the stored summary of a liked conclusion. The details
 * open and close in place by the persisted identity of the snapshot (its
 * deterministic document ID), so the timeline, the keyboard and the focus
 * stay put while the stored evidence is read.
 */
function SavedInsightItem({
  insight,
  indicatorsById,
  isNameRevealed
}: {
  insight: SavedInsight;
  indicatorsById: Map<string, Indicator>;
  isNameRevealed: boolean;
}) {
  const [isOpen, setOpen] = useState(false);
  const detailId = useId();
  const labels = snapshotIndicatorLabels(insight, indicatorsById, isNameRevealed);
  const text = (value: string) => snapshotText(insight, indicatorsById, isNameRevealed, value);
  const headline = insight.headlineTemplate ? snapshotHeadline(insight, labels) : text(insight.headline);
  const sigil = snapshotSigil(insight, labels);
  const tone = KIND_TONE[insight.type];

  return (
    <li className="rounded-lg bg-surface-container-lowest shadow-sm p-space-md flex flex-col gap-space-sm">
      <article className="flex flex-col gap-space-sm">
        <div className="flex items-center justify-between gap-space-xs min-w-0">
          <span className="flex items-center gap-1.5 min-w-0 text-on-surface-variant">
            <MaterialIcon name="schedule" size={17} className="text-primary shrink-0" />
            <span className="font-label-code text-label-code uppercase tracking-wider truncate">
              Salvo em {savedAtLabel(insight.likedAt)}
            </span>
          </span>
          <span
            className={clsx(
              'flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container font-label-md text-label-md font-semibold shrink-0',
              tone
            )}
          >
            <MaterialIcon name={KIND_ICON[insight.type]} size={16} />
            {!isNameRevealed && !insight.headlineTemplate && !insight.sigil ? insightCategoryLabel(insight.type) : text(insight.category)}
          </span>
        </div>

        {sigil && (
          <span className="self-start px-2 py-0.5 rounded-full bg-surface-container-high font-label-code text-label-code uppercase tracking-wider text-on-surface-variant">
            {sigil}
          </span>
        )}

        <p className={clsx('text-on-surface leading-snug', HEADLINE_CLASS[insight.type])}>
          {headline}
        </p>

        <div className="flex flex-col gap-1 font-body-sm text-body-sm text-on-surface-variant">
          <span className="flex items-center gap-1.5 min-w-0">
            <MaterialIcon name="today" size={15} className="shrink-0" />
            <span className="truncate">Janela: {timelineWindowLabel(insight.period)}</span>
          </span>
          <span className="flex items-center gap-1.5 min-w-0">
            <MaterialIcon name="dataset" size={15} className="shrink-0" />
            <span className="truncate">{text(insight.basis)}</span>
          </span>
        </div>

        <button
          type="button"
          className="self-start min-h-[44px] min-w-[44px] flex items-center gap-1 px-3 rounded-full font-label-lg text-label-lg text-primary hover:bg-surface-container-low active:scale-95 transition-all"
          aria-expanded={isOpen}
          aria-controls={detailId}
          aria-label={`Detalhes: ${headline}`}
          onClick={() => setOpen(open => !open)}
        >
          <MaterialIcon name="info" size={16} />
          <span>Detalhes</span>
          <MaterialIcon name={isOpen ? 'expand_more' : 'chevron_right'} size={16} />
        </button>

        {isOpen && (
          <div
            id={detailId}
            className="rounded-lg bg-surface-container-low p-space-md flex flex-col gap-space-sm"
          >
            {insight.metric && (
              <span
                className={clsx(
                  'self-start px-2 py-0.5 rounded-full bg-surface-container-highest font-label-code text-label-code font-semibold',
                  tone
                )}
              >
                {text(insight.metric)}
              </span>
            )}

            <dl className="flex flex-col gap-1">
              {insight.detail.map((line, index) => (
                <div
                  key={`${line.label}-${index}`}
                  className="flex items-baseline justify-between gap-space-sm font-body-sm text-body-sm"
                >
                  <dt className="text-on-surface-variant min-w-0">{text(line.label)}</dt>
                  <dd className="text-on-surface text-right font-medium shrink-0 m-0">{text(line.value)}</dd>
                </div>
              ))}
            </dl>

            {insight.filtro && (
              <p className="font-body-sm text-body-sm text-on-surface-variant leading-snug">
                <span className="font-semibold text-on-surface">Filtro:</span> {text(insight.filtro)}
              </p>
            )}
            {insight.limitation && (
              <p className="font-body-sm text-body-sm text-outline italic">{text(insight.limitation)}</p>
            )}
            {insight.ressalva && (
              <p className="font-body-sm text-body-sm text-outline italic">{text(insight.ressalva)}</p>
            )}
          </div>
        )}
      </article>
    </li>
  );
}

export const SavedInsightsPage: React.FC = () => {
  const { user } = useFirebase();
  const uid = user?.uid;
  const { insights, loading, error, retry } = useSavedInsights(uid);
  const { indicators } = useIndicators(uid);
  const { isNameRevealed } = usePrivacyMode();
  const indicatorsById = useMemo(
    () => new Map(indicators.map(indicator => [indicator.id, indicator])),
    [indicators]
  );

  return (
    <div className="w-full max-w-xl mx-auto px-gutter pt-space-sm pb-10 flex flex-col gap-space-lg">
      <header className="flex flex-col gap-space-md pt-2">
        <div className="flex items-start justify-between gap-space-sm">
          <div className="flex flex-col gap-1 min-w-0">
            <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface tracking-tight">
              Conclusões salvas
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant">
              Sua timeline de descobertas curtidas.
            </p>
          </div>
          {!loading && !error && insights.length > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-primary-fixed/60 text-on-primary-fixed font-label-code text-label-code uppercase shrink-0">
              {insights.length} {insights.length === 1 ? 'salva' : 'salvas'}
            </span>
          )}
        </div>
      </header>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl bg-error-container text-on-error-container px-space-md py-space-sm font-body-sm text-body-sm flex flex-col gap-space-sm"
        >
          <p>Não foi possível carregar suas conclusões salvas. Verifique a conexão e tente novamente.</p>
          <button
            type="button"
            className="self-start min-h-[44px] px-4 rounded-full bg-on-error-container text-error font-label-lg text-label-lg flex items-center gap-1.5 active:scale-95 transition-transform shadow-sm"
            onClick={retry}
          >
            <MaterialIcon name="refresh" size={18} />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : loading ? (
        <div role="status" aria-live="polite" className="flex flex-col gap-space-sm">
          <span className="font-body-sm text-body-sm text-on-surface-variant">Carregando…</span>
          <div aria-hidden="true" className="h-24 rounded-lg bg-surface-container-low animate-pulse" />
        </div>
      ) : insights.length === 0 ? (
        <section className="rounded-2xl bg-surface-container-low p-space-lg flex flex-col gap-space-md text-center">
          <span
            className="w-12 h-12 rounded-full bg-primary-fixed text-primary flex items-center justify-center mx-auto shadow-sm"
            aria-hidden="true"
          >
            <MaterialIcon name="auto_awesome" size={26} />
          </span>
          <div className="flex flex-col gap-1">
            <h2 className="font-headline-md text-headline-md text-on-surface">Nenhuma conclusão salva</h2>
          </div>
          <Link
            to="/dashboard"
            className="w-full min-h-[44px] rounded-full bg-primary-container text-on-primary font-label-lg text-label-lg flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-transform"
          >
            <MaterialIcon name="insights" size={20} />
            <span>Ver descobertas</span>
          </Link>
        </section>
      ) : (
        <ol className="flex flex-col gap-space-md" aria-label="Conclusões salvas por data">
          {insights.map(insight => (
            <SavedInsightItem
              key={insight.id}
              insight={insight}
              indicatorsById={indicatorsById}
              isNameRevealed={isNameRevealed}
            />
          ))}
        </ol>
      )}
    </div>
  );
};

export default SavedInsightsPage;