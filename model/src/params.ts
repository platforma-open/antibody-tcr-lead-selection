import { canonicalizeJson } from "@platforma-sdk/model";
import { convertFilterUI, convertRankingOrderUIForParams } from "./converters";
import type { BlockData, BlockParams, Filter, RankingOrder, ScopedColumnId } from "./types";
import { readInitializedForAnchor, withRankingWeights } from "./util";

/** How many leads a new block selects. */
export const DEFAULT_TOP_CLONOTYPES = 100;

/** A new block behaves as the block always has; `balanced` is opted into. */
export const DEFAULT_RANKING_MODE: BlockData["rankingMode"] = "priority";

/**
 * Block data projected onto the kind's params, for template export.
 *
 * The ranking and filter entries travel: `relocateBlockIds` points every
 * column identifier they carry at the blocks of the project being built
 * before the kind's parser or `applyParams` ever see them. They go out through
 * the same converters the args lambda uses, so the per-row UI extras (`id`,
 * `isExpanded`) stay behind.
 *
 * View state — the table, the four graphs, the alignment model — never
 * crosses, nor does `inVivoScoreRemovedNotice`, which a migration sets for the
 * stored projects it affected and not for a project built here. The two
 * `…InitializedForAnchor` slots do cross, and they carry their weight: each
 * holds a bare stringified anchor beside the preset it was applied under, so
 * relocation rewrites the anchor while leaving the preset alone, and the
 * applied block recognizes the ranking and filter lists above as already
 * applied instead of replacing them with the landing dataset's defaults.
 * They go out through `readInitializedForAnchor`, so a slot still stored as
 * the old joined string leaves split, in the shape the kind accepts.
 */
export function templateParams(data: BlockData): BlockParams {
  return {
    input: data.input,

    preset: data.preset,
    topClonotypes: data.topClonotypes,
    kabatNumbering: data.kabatNumbering,
    rankingMode: data.rankingMode,
    rankingOrder: convertRankingOrderUIForParams(data.rankingOrder),
    filters: convertFilterUI(data.filters),
    diversificationColumn: data.diversificationColumn,
    filtersInitializedForAnchor: readInitializedForAnchor(data.filtersInitializedForAnchor),
    rankingsInitializedForAnchor: readInitializedForAnchor(data.rankingsInitializedForAnchor),

    customBlockLabel: data.customBlockLabel,
  };
}

/**
 * The kind's params put onto live block data — the inverse of {@link templateParams}.
 *
 * Every field `templateParams` emits is whole: absent from `params` means the
 * default a new block has, not the value `data` held. The ranking and filter
 * lists are the params' lists, in their order. A row keeps the UI extras
 * `templateParams` drops (`id`, `isExpanded`) from the stored row that picked the
 * same column, so an applied list that names the same columns renders as the
 * same cards; a row with no stored match comes without them.
 *
 * Everything else is kept from `data`: the view state, the alignment model,
 * `inVivoScoreRemovedNotice`, and `subtitleLabel`, which the UI resyncs from the
 * result pool whenever `input` changes.
 */
export function applyParams(data: BlockData, params: BlockParams): BlockData {
  return {
    ...data,
    customBlockLabel: params.customBlockLabel ?? "",
    input: params.input,
    preset: params.preset,
    topClonotypes: params.topClonotypes ?? DEFAULT_TOP_CLONOTYPES,
    kabatNumbering: params.kabatNumbering,
    // A template's rows may predate weights, so fill them as the migration does.
    rankingOrder: withRankingWeights(withRowExtras(params.rankingOrder ?? [], data.rankingOrder)),
    rankingMode: params.rankingMode ?? DEFAULT_RANKING_MODE,
    filters: withRowExtras(params.filters ?? [], data.filters),
    diversificationColumn: params.diversificationColumn,
    filtersInitializedForAnchor: params.filtersInitializedForAnchor,
    rankingsInitializedForAnchor: params.rankingsInitializedForAnchor,
  };
}

// ---------------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------------

type RowExtras = { id?: string; isExpanded?: boolean };

/**
 * Each params row with the `id` and `isExpanded` of the first unclaimed stored
 * row on the same column (rows with no column pair with each other). A stored
 * row is claimed once, so the card keys stay unique.
 */
function withRowExtras<P extends RankingOrder | Filter>(
  rows: readonly P[],
  stored: readonly (P & RowExtras)[],
): (P & RowExtras)[] {
  const unclaimed = [...stored];
  return rows.map((row) => {
    const key = columnKey(row.value);
    const i = unclaimed.findIndex((s) => columnKey(s.value) === key);
    if (i < 0) return { ...row };
    const [{ id, isExpanded }] = unclaimed.splice(i, 1);
    return {
      ...row,
      ...(id !== undefined && { id }),
      ...(isExpanded !== undefined && { isExpanded }),
    };
  });
}

function columnKey(value: ScopedColumnId | undefined): string {
  return value === undefined ? "" : canonicalizeJson(value);
}
