import type { MaterialIconName } from '@components/ui/MaterialIcon';
import type { SavedInsight } from '@features/curation/types';

/**
 * Shared presentation maps of the saved conclusions (timeline and historical
 * detail). Same icons, tones and headline scales in both places, so the detail
 * reads as the same card the user liked.
 */

export const KIND_ICON: Record<SavedInsight['type'], MaterialIconName> = {
  dayPortrait: 'today',
  dayComparison: 'swap_horiz',
  booleanPresence: 'check_circle',
  ordinalDistribution: 'pie_chart',
  trend: 'trending_up',
  association: 'compare_arrows'
};

export const KIND_TONE: Record<SavedInsight['type'], string> = {
  dayPortrait: 'text-secondary',
  dayComparison: 'text-secondary',
  booleanPresence: 'text-secondary',
  ordinalDistribution: 'text-secondary',
  trend: 'text-tertiary',
  association: 'text-primary'
};

export const HEADLINE_CLASS: Record<SavedInsight['type'], string> = {
  dayPortrait: 'font-body-md text-body-md',
  dayComparison: 'font-body-md text-body-md',
  booleanPresence: 'font-body-md text-body-md',
  ordinalDistribution: 'font-body-md text-body-md',
  trend: 'font-body-lg text-body-lg',
  association: 'font-headline-md text-headline-md'
};