import {
  Annotation,
  Column,
  ColumnsCollection,
  collectLinkerColumns,
  collectLinkerIds,
  createGlobalPObjectId,
  DataColumn,
  extractPObjectId,
  canonicalizeAxisId,
  isGlobalPObjectId,
  isPlRef,
  parseJsonSafely,
  readAnnotation,
  readAnnotationJson,
  type AxisSpec,
  type ColumnRecipe,
  type PColumnSpec,
  type PlRef,
  type PObjectId,
  type RelaxedColumnSelector,
} from "@platforma-sdk/model";
import type {
  BlockData,
  ColumnsMeta,
  InitializedForAnchor,
  PlTableFiltersDefault,
  RankingOrder,
  RankingOrderUI,
  ScopedColumnId,
  WeightedRankingOrderUI,
  WorkflowPreset,
} from "./types";

/**
 * The canonical column identifier for an anchor, as the defaults-init guard
 * stores it.
 *
 * The single place it is minted: the UI computes the current key with it and the
 * `Ver_2026_08_20` migration rewrites stored values with it, so the two can never
 * disagree on bytes for the same anchor — which they would if one used
 * `JSON.stringify` and the other canonicalized, and which matters because
 * relocation re-emits the stored value canonically when a template is applied.
 *
 * `createGlobalPObjectId` is the SDK's named constructor for this id form, and it
 * takes the two fields rather than the object: an oddly-ordered `PlRef` cannot
 * leak its key order in, and stray fields on the ref — `requireEnrichments`, say,
 * which does not change which column is meant — cannot reach the id. The
 * narrowing is what keeps this cast-free; the constructor always produces the
 * global form, so the `undefined` branch is unreachable in practice.
 */
export function anchorInitializedId(ref: PlRef): InitializedForAnchor["anchor"] | undefined {
  const id = createGlobalPObjectId(ref.blockId, ref.name);
  return isGlobalPObjectId(id) ? id : undefined;
}

/** The input a run, a config or a list is for: the anchor plus its dataset filter, as canonical
 *  column ids (undefined = no anchor). A different filter is a different input, as a different
 *  anchor is. Outputs carry it so the UI can tell those computed for a previous input. */
export function inputKeyOf(
  anchor: PlRef | undefined,
  filter: PlRef | undefined,
): string | undefined {
  if (!anchor) return undefined;
  return `${anchorInitializedId(anchor) ?? ""}|${filter ? (anchorInitializedId(filter) ?? "") : ""}`;
}

/**
 * Reads a stored defaults-init slot in either shape it has had: the
 * `{ anchor, preset }` object, or the older `JSON.stringify(anchor) + "::" +
 * preset` string.
 *
 * Stored data has been seen holding the string even after the `Ver_2026_08_20`
 * migration split it, and the kind rejects the string, so a template exported
 * from such a block cannot be applied. Everything that hands the slot on reads
 * it through here.
 *
 * The string is split at the LAST `"::"`: a block id or column name can itself
 * contain a colon, so a leftmost split would cut the anchor JSON in half. The
 * tail is the preset — `"none"` when none was selected.
 *
 * Either way the anchor is re-minted through `anchorInitializedId` rather than
 * carried over verbatim: the old string was written with `JSON.stringify`, whose
 * key order is whatever the object happened to have, and the UI and relocation
 * both compare against the canonical form. An anchor that does not parse as a
 * reference drops the whole slot: an unreadable anchor is worse than none, and
 * absent is exactly what "not initialized" means.
 */
export function readInitializedForAnchor(stored: unknown): InitializedForAnchor | undefined {
  const parts = initializedSlotParts(stored);
  if (parts === undefined) return undefined;

  const parsed = parseJsonSafely(parts.anchor);
  // `isPlRef` only demands the two fields be present, so their types are checked
  // here too: the id constructor would happily canonicalize a non-string.
  if (!isPlRef(parsed) || typeof parsed.blockId !== "string" || typeof parsed.name !== "string")
    return undefined;

  const anchor = anchorInitializedId(parsed);
  if (anchor === undefined) return undefined;

  return { anchor, preset: parts.preset as InitializedForAnchor["preset"] };
}

/** Underlying primary `PlRef` from `data.input` — undefined when no dataset is picked. */
export function getInputAnchorRef(data: Pick<BlockData, "input">): PlRef | undefined {
  return data.input?.primary.column;
}

/** Optional filter `PlRef` the user picked alongside the primary in `PlDatasetSelector`. */
export function getInputFilterRef(data: Pick<BlockData, "input">): PlRef | undefined {
  return data.input?.primary.filter;
}

/** Exact-match string matcher for a column/axis selector value. */
export const exactMatch = (value: string) => [{ type: "exact" as const, value }];

/**
 * Spec behind a `PlRef`, or undefined when there is nothing to render from.
 *
 * A missing column is a normal state for this block, not an error: it works with
 * whatever the upstream graph happens to provide and ignores the rest. `Column(ref)`
 * returns undefined both while a column resolves and when it is absent, and `absent`
 * shows up in normal configurations too, so it must not drive a warning.
 */
export function getSpecByRef(ref: PlRef | undefined): PColumnSpec | undefined {
  return ref === undefined ? undefined : Column(ref)?.getSpec();
}

/** Common host-side exclude selectors shared across filter/rank/table discovery.
 *  Linker columns and per-sequence annotations are dropped from discovery
 *  *results* — linkers still stay in the source collection so anchored
 *  discovery can traverse them. */
export const commonExcludeSelectors: RelaxedColumnSelector[] = [
  { annotations: { [Annotation.IsLinkerColumn]: "true" } },
  { annotations: { [Annotation.Sequence.IsAnnotation]: "true" } },
];

/** Cluster-id axis / column names. Both unprefixed (post-peptide-adaptation)
 *  and `pl7.app/vdj/`-prefixed (pre-peptide) names are recognized so older
 *  clonotype-clustering instances remain selectable. */
export const CLUSTER_ID_AXIS_NAMES: ReadonlySet<string> = new Set([
  "pl7.app/clusterId",
  "pl7.app/vdj/clusterId",
]);
export const isClusterIdAxisName = (name: string): boolean => CLUSTER_ID_AXIS_NAMES.has(name);

/**
 * Per-sample data stays out of everything keyed by clonotype: the filter and
 * ranking options and the result table.
 *
 * The block selects clonotypes. A filter or a ranking reads one value per
 * clonotype, and the table shows one row per selected clonotype. A column keyed
 * by the sample axis has a value per sample, and one clonotype can occur in
 * several samples, so it has no single value for a clonotype. The join behind
 * the table has no way to reduce several values to one: it keeps them all, and
 * the clonotype's row repeats once per value. A summary such as the number of
 * samples or supporting cells is meaningful per clonotype only when an upstream
 * block computes it as a clonotype-keyed column.
 *
 * Two rules enforce this, and both discoveries apply both:
 *
 * - {@link perSampleColumnSelector} drops a column that carries the sample axis
 *   from the results.
 * - {@link withoutPerSampleLinked} drops, after discovery, a column reached through
 *   a linker that carries the sample axis. The single-cell
 *   cell linker `[sampleId, cellId, clonotypeKey]` is one: the engine joins along
 *   it from a clonotype to each of its cells and then drops the cell axes, so
 *   every column reached through it repeats the clonotype once per cell. Each
 *   such column is joined separately and the copies multiply, so a clonotype of
 *   `c` cells becomes `c^n` rows for `n` columns, which exhausts memory on real
 *   data. The first rule alone does not cover a column found one linker further
 *   on, from the cells, that no longer carries the sample axis.
 */
export function perSampleColumnSelector(sampleAxisName: string): RelaxedColumnSelector {
  return { axes: [{ name: exactMatch(sampleAxisName) }], partialAxesMatch: true };
}

/**
 * Drops the columns reached through a linker that carries the sample axis; see
 * {@link perSampleColumnSelector}.
 *
 * Runs on the results, not on the source: `ColumnsCollection.filter` never returns a linker,
 * so a filtered source has none left and discovery reaches no linked column at all.
 * A linker whose spec cannot be read yet counts as per-sample.
 */
export function withoutPerSampleLinked<R extends ColumnRecipe>(
  recipes: R[],
  sampleAxisName: string,
): R[] {
  const verdicts = new Map<PObjectId, boolean>();
  const isPerSampleLinker = (id: PObjectId): boolean => {
    let verdict = verdicts.get(id);
    if (verdict === undefined) {
      const axes = DataColumn.fromId(id)?.getSpec().axesSpec;
      verdict = axes?.some((axis) => axis.name === sampleAxisName) ?? true;
      verdicts.set(id, verdict);
    }
    return verdict;
  };
  return recipes.filter((c) => !collectLinkerIds(c).some(isPerSampleLinker));
}

/**
 * Host-side excludes for the "selectable for filter/rank" discovery: linkers,
 * per-sequence annotations, the label column, clonotype-mapping (clusterId-named)
 * columns, and per-sample columns (see {@link perSampleColumnSelector}). Pushed into `discover`/`filter`
 * so non-matching columns never have their spec fetched into the sandbox. The two
 * predicates that CAN'T be selectors — File value type and lead-selection-produced
 * columns — remain in {@link isSelectableMatch}, paid only for the survivors.
 */
export function discoveryExcludeSelectors(sampleAxisName: string): RelaxedColumnSelector[] {
  return [
    ...commonExcludeSelectors,
    { name: exactMatch(Annotation.Label) },
    ...[...CLUSTER_ID_AXIS_NAMES].map((name) => ({ name: exactMatch(name) })),
    perSampleColumnSelector(sampleAxisName),
  ];
}

/** Trace-step `type` stamped by a lead-selection block onto the columns it produces. */
const LEAD_SELECTION_TRACE_TYPE = "milaboratories.antibody-tcr-lead-selection";

/** True when the column was produced *by* a lead-selection block, as opposed to merely
 *  being downstream of one. `pSpec.makeTrace` appends the producing block as the LAST
 *  trace step, so only the final entry identifies the producer — a substring match on
 *  the whole trace also (wrongly) catches everything computed downstream of a Selected
 *  Leads step (3D structure prediction/clustering/liabilities, etc.). */
export function isProducedByLeadSelection(spec: PColumnSpec): boolean {
  const trace = readAnnotationJson(spec, Annotation.Trace);
  return (
    Array.isArray(trace) &&
    trace.length > 0 &&
    trace[trace.length - 1]?.type === LEAD_SELECTION_TRACE_TYPE
  );
}

/** Domain key a block stamps on columns it computed on a subset of its dataset. Its value is the
 *  subset column's result-pool id (see {@link anchorInitializedId}). */
export const SUBSET_DOMAIN = "pl7.app/inputSubset";
/** The earlier name of {@link SUBSET_DOMAIN}, still carried by columns from runs made before
 *  the rename. */
const LEGACY_SUBSET_DOMAIN = "pl7.app/subset";

/** The subset a column or axis was computed on, read from its domain under either name
 *  (undefined = full data). */
export function inputSubsetOf(domain: Record<string, string> | undefined): string | undefined {
  return domain?.[SUBSET_DOMAIN] ?? domain?.[LEGACY_SUBSET_DOMAIN];
}

/**
 * The columns this block may pick as automatic defaults when it runs on `subsetId` (undefined =
 * the full dataset). Manual picks are not restricted; only the defaults follow the rule:
 *
 * - A column computed on a different subset is never a default: outside that subset it has no
 *   values, so defaulting to it would silently rank or filter out everything else.
 * - A full-data run takes only full-data columns.
 * - A subset run prefers the column computed on its own subset, and falls back to the full-data
 *   version of the same column.
 */
export function defaultsForSubset(
  columns: ColumnRecipe[],
  subsetId: string | undefined,
): ColumnRecipe[] {
  const subsetOf = (c: ColumnRecipe) => inputSubsetOf(c.getSpec().domain);
  const allowed = columns.filter((c) => {
    const subset = subsetOf(c);
    return subset === undefined || subset === subsetId;
  });
  if (subsetId === undefined) return allowed;
  // Identity without the stamp: the full-data and subset versions of one column share it.
  // Builds an identity string from the name plus the domain with the subset stamp removed.
  const sansSubset = (c: ColumnRecipe) => {
    const spec = c.getSpec();
    const domain = Object.entries(spec.domain ?? {})
      .filter(([key]) => key !== SUBSET_DOMAIN && key !== LEGACY_SUBSET_DOMAIN)
      .sort(([a], [b]) => a.localeCompare(b));
    return spec.name + JSON.stringify(domain);
  };
  // get the equivalent full-data column identities of subset columns
  const subsetVersions = new Set(allowed.filter((c) => subsetOf(c) === subsetId).map(sansSubset));
  // Keep a full-data column only if no subset version with the same identity exists.
  return allowed.filter((c) => subsetOf(c) !== undefined || !subsetVersions.has(sansSubset(c)));
}

/** Which clusterings may be the automatic diversification default on `subsetId`: those on the
 * run's own subset if any, otherwise the full-data ones. */
export function defaultClusteringSubset(
  available: (string | undefined)[],
  subsetId: string | undefined,
): string | undefined {
  return subsetId !== undefined && available.includes(subsetId) ? subsetId : undefined;
}

/**
 * True when a column carries no readable value. Presence is the whole signal.
 *
 * Requires the annotation. Requires axes that are a subset of the anchor's. Axis identity
 * is name, type, domain and context-domain. An axis that differs in any of them is a
 * different axis. A column that carries one is not presence-only.
 *
 * `matchAxisId` accepts an extra domain key on the column axis. This check does not.
 * A column reached through a linker keeps its own axes and reads as not presence-only.
 */
export function isPresenceOnlyColumn(spec: PColumnSpec, anchorSpec: PColumnSpec): boolean {
  if (spec.annotations?.[Annotation.IsSubset] !== "true") return false;
  return isOnAnchorAxes(spec, anchorSpec);
}

/**
 * True when every axis of the column is one of the anchor's axes. Axis identity is name,
 * type, domain and context-domain.
 *
 * A column reached through a linker carries an axis the anchor does not have and reads
 * as not on the anchor's axes.
 */
export function isOnAnchorAxes(spec: PColumnSpec, anchorSpec: PColumnSpec): boolean {
  const anchorAxes = new Set(anchorSpec.axesSpec.map(canonicalizeAxisId));
  return spec.axesSpec.every((axis) => anchorAxes.has(canonicalizeAxisId(axis)));
}

/** Axis names that key a dataset's records. See {@link recordSource} for the producers. */
const RECORD_AXIS_NAMES: ReadonlySet<string> = new Set([
  "pl7.app/vdj/clonotypeKey",
  "pl7.app/vdj/scClonotypeKey",
  "pl7.app/variantKey",
]);

/** The anchor's record axis, found by name, not by position. */
export function findRecordAxis(anchorSpec: PColumnSpec): AxisSpec | undefined {
  return anchorSpec.axesSpec.find((axis) => RECORD_AXIS_NAMES.has(axis.name));
}

/**
 * True when the axis keys the records of a dataset other than the anchor's.
 *
 * The anchor's record axis domain is its dataset identity (run id, chain, key structure); a
 * record axis of the same dataset carries all of it, a narrower one (e.g. per chain) adds
 * keys. A record axis without that identity belongs to another dataset. An undomained
 * anchor record axis gives no identity to compare, so only that exact axis counts as own.
 * An anchor with no record axis has no identity at all, and nothing counts as foreign.
 */
function isOtherDatasetRecordAxis(axis: AxisSpec, anchorSpec: PColumnSpec): boolean {
  if (!RECORD_AXIS_NAMES.has(axis.name)) return false;
  const anchorRecordAxis = findRecordAxis(anchorSpec);
  if (anchorRecordAxis === undefined) return false;
  const identity = Object.entries(anchorRecordAxis.domain ?? {});
  if (identity.length === 0) {
    return canonicalizeAxisId(axis) !== canonicalizeAxisId(anchorRecordAxis);
  }
  return !identity.every(([key, value]) => axis.domain?.[key] === value);
}

/**
 * True when the column, or a linker it was reached through, is keyed by another dataset's
 * records — e.g. a single-cell reference joined to the anchor by VDJ Integration.
 *
 * Links inside the anchor's own dataset (clusters, lineages) never cross a foreign record
 * axis and do not count.
 */
export function isFromAnotherDataset(
  spec: PColumnSpec,
  linkerSpecs: PColumnSpec[],
  anchorSpec: PColumnSpec,
): boolean {
  return [spec, ...linkerSpecs].some((s) =>
    s.axesSpec.some((axis) => isOtherDatasetRecordAxis(axis, anchorSpec)),
  );
}

/**
 * True when every axis of the column is one of the anchor's axes or an axis a linker on its
 * path maps the anchor's records to (a cluster, a lineage). Such a column resolves to one
 * value per anchor record; a column with an unlinked extra axis (e.g. a contrast) does not.
 */
export function isKeyedByAnchorRecords(
  spec: PColumnSpec,
  linkerSpecs: PColumnSpec[],
  anchorSpec: PColumnSpec,
): boolean {
  const reachable = new Set(
    [anchorSpec, ...linkerSpecs].flatMap((s) => s.axesSpec.map(canonicalizeAxisId)),
  );
  return spec.axesSpec.every((axis) => reachable.has(canonicalizeAxisId(axis)));
}

/** Traversal scope shared by every anchored discovery in the model: filter and ranking
 *  options, defaults, the MSA frame and the results table. */
export const ANCHORED_DISCOVERY = { mode: "enrichment", maxHops: 4 } as const;

/** JS post-filter for the residual predicates that {@link discoveryExcludeSelectors}
 *  can't express host-side: File value type (`File` is not a matchable `ValueType`)
 *  and columns produced by a lead-selection block (last-trace-step check on parsed
 *  JSON). Paid only for the survivors of the host-side exclude. */
export function isSelectableMatch(c: ColumnRecipe): boolean {
  const spec = c.getSpec();
  return !isProducedByLeadSelection(spec);
}

/**
 * Whether the ranking options include a discovered column.
 *
 * Presence-only columns carry nothing to order by. A column the saved ranking names stays
 * in the options. Dropping the last one resets the list to preset defaults.
 */
export function isRankableMatch(
  c: ColumnRecipe,
  anchorSpec: PColumnSpec,
  rankedColumnIds: ReadonlySet<PObjectId>,
): boolean {
  if (!isSelectableMatch(c)) return false;
  if (rankedColumnIds.has(extractPObjectId(c.id))) return true;
  return !isPresenceOnlyColumn(c.getSpec(), anchorSpec);
}

/** Weight a ranking row gets when nothing has set one. */
export const DEFAULT_RANKING_WEIGHT = 1;

// Bounds of the ranking weight
export const MIN_RANKING_WEIGHT = 0;
export const MAX_RANKING_WEIGHT = 1000;

/**
 * Whether a stored weight is one the score can use.
 */
export function rankingWeightError(weight: number): string | undefined {
  if (!Number.isFinite(weight)) return "Not a number";
  if (weight <= MIN_RANKING_WEIGHT) return `Above ${MIN_RANKING_WEIGHT}`;
  if (weight > MAX_RANKING_WEIGHT) return `Max ${MAX_RANKING_WEIGHT}`;
  return undefined;
}

export function isUsableRankingWeight(weight: number): boolean {
  return rankingWeightError(weight) === undefined;
}

/**
 * Fills in the weight of every ranking row that has none.
 *
 * Every row gets the same weight. A list arriving without weights was a priority order and stays
 * one — the block migrates into `priority` mode, where weights go unused — so they carry no
 * ordering of their own and start level for the balanced score.
 */
export function withRankingWeights(
  rows: readonly RankingOrderUI[] | undefined,
): WeightedRankingOrderUI[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => ({ ...row, weight: row.weight ?? DEFAULT_RANKING_WEIGHT }));
}

/** Each weight as a fraction of all of them: `w / Σw`. Zero-sum lists read as equal. */
export function normalizeWeights(weights: readonly number[]): number[] {
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (!(total > 0)) return weights.map(() => 1 / weights.length);
  return weights.map((w) => w / total);
}

/** Whether a ranking metric describes one record, a whole cluster of them, or something the
 * record is linked to: another dataset's record, a lineage.
 * The record label comes from the detected modality: Peptide, Variant, Clonotype, or Sequence.
 */
export type RankingLevel = "clonotype" | "cluster" | "linked";

/**
 * Which level a ranking metric acts on. `peerLinked` is true for a column reached through a
 * link between two datasets: it describes the other dataset's record, whatever its axes are.
 */
export function rankingLevelOf(
  spec: PColumnSpec,
  anchorSpec: PColumnSpec,
  peerLinked: boolean,
): RankingLevel {
  const recordAxisName = anchorSpec.axesSpec[1]?.name;
  if (recordAxisName === undefined) return "clonotype";
  if (peerLinked) return "linked";
  if (spec.axesSpec.some((axis) => axis.name === recordAxisName)) return "clonotype";
  return spec.axesSpec.some((axis) => isClusterIdAxisName(axis.name)) ? "cluster" : "linked";
}

/** What one record is called: Clonotype, Peptide, Variant, or Sequence when unplaceable. */
export function recordLabel(anchorSpec: PColumnSpec): string {
  switch (recordSource(anchorSpec)) {
    case "peptide":
      return "Peptide";
    case "amplicon":
      return "Variant";
    case "vdj":
      return "Clonotype";
    default:
      return "Sequence";
  }
}

/**
 * What each level is called, for this dataset. Model-side because `PlDropdown` reads its
 * `group` off the option itself.
 */
export function rankingLevelLabels(anchorSpec: PColumnSpec): Record<RankingLevel, string> {
  return { cluster: "Cluster", clonotype: recordLabel(anchorSpec), linked: "Linked" };
}

/**
 * Collapses discovery results to one recipe per storage column, first hit wins.
 *
 * Restores the pre-migration shape of a discovery result. The old
 * `findColumns()` reduced hits into a `Map<PObjectId, ColumnMatch>` keyed by the
 * leaf column, merging several reachability variants into one entry; the new
 * `discover().getColumns()` returns one recipe *per variant* instead. Since the
 * wire format is the leaf id (see {@link ScopedColumnId.column}), variants of the
 * same column would otherwise become several dropdown entries sharing one value.
 *
 * Only for the user-facing filter/ranking lists. The table wants the full
 * recipes: their distinct ids are what `createPlDataTableV3` joins on.
 */
export function dedupByLeafId(recipes: ColumnRecipe[]): ColumnRecipe[] {
  const seen = new Set<PObjectId>();
  return recipes.filter((c) => {
    const leaf = extractPObjectId(c.id);
    if (seen.has(leaf)) return false;
    seen.add(leaf);
    return true;
  });
}

// The Repertoire Score exported by the repertoire-score block. When present
// upstream it is used as the primary In Vivo ranking.
export const REPERTOIRE_SCORE_COLUMN_NAME = "pl7.app/vdj/repertoireScore";

/**
 * Converts a discovered column recipe to a ScopedColumnId for the workflow wire format.
 *
 * `extractPObjectId` walks the recipe id down to the storage column it ends at.
 * For a direct hit that is already the id itself; for a hit reached through a
 * linker chain it strips the `ColumnDiscoveredId` wrapper the workflow cannot
 * read. See the note on {@link ScopedColumnId.column}.
 */
export function matchToColumnId(recipe: ColumnRecipe, anchorRef: PlRef): ScopedColumnId {
  return { anchorRef, column: extractPObjectId(recipe.id) };
}

// SHM mutation columns that are replaced by the Repertoire Score in ranking.
export const IN_VIVO_MUTATION_COLUMNS = new Set([
  "pl7.app/vdj/sequence/fractionCDRMutations",
  "pl7.app/vdj/sequence/nMutations",
  "pl7.app/vdj/sequence/nAAMutationsCDR",
  "pl7.app/vdj/sequence/nAAMutationsFWR",
]);

/** One rank of a preset's default rankings or filters. Two entries may share a name and
 *  differ by domain: `pl7.app/enrichment` is Max Log2FC under `type: "max"` and a
 *  per-comparison fold change under `type: "comparison"`. `default` overrides the column's
 *  own cutoff, and supplies one for a column that carries none. */
export type PresetPriorityEntry = {
  names: string[];
  domain?: Record<string, string>;
  default?: PlTableFiltersDefault["default"];
};

// In Vivo preset rankings, in the order the criteria apply in `priority` mode.
export const IN_VIVO_RANKING_PRIORITY: readonly PresetPriorityEntry[] = [
  { names: ["pl7.app/vdj/repertoireScore"] },
  { names: ["pl7.app/developabilityScore", "pl7.app/vdj/developabilityScore"] },
];

// In Vivo preset filters. The two mutation columns carry no cutoff of their own, so the
// entries supply the preset's.
export const IN_VIVO_FILTER_PRIORITY: readonly PresetPriorityEntry[] = [
  {
    names: ["pl7.app/vdj/sequence/fractionCDRMutations"],
    default: { type: "number_greaterThan", reference: 0.5 },
  },
  {
    names: ["pl7.app/vdj/sequence/nMutations"],
    default: { type: "number_greaterThanOrEqualTo", reference: 3 },
  },
  { names: ["pl7.app/developabilityRisk", "pl7.app/vdj/developabilityRisk"] },
  { names: ["pl7.app/vdj/isProductive"] },
];

/** In Vitro preset rankings, shared with the peptide preset. Max Frequency precedes
 *  Developability cost as the first per-element criterion: enrichment run on clusters gives a
 *  cluster's members one shared Max Log2FC, so only a per-element value orders them. */
export const IN_VITRO_RANKING_PRIORITY: readonly PresetPriorityEntry[] = [
  { names: ["pl7.app/enrichment"], domain: { "pl7.app/enrichment/type": "max" } },
  { names: ["pl7.app/vdj/enrichment"] },
  // Max clonotype frequency (clonotype-enrichment with clusterd input)
  { names: ["pl7.app/maxFrequency"] },
  { names: ["pl7.app/developabilityScore", "pl7.app/vdj/developabilityScore"] },
  // User defined enrichment exports
  { names: ["pl7.app/enrichment"], domain: { "pl7.app/enrichment/type": "comparison" } },
];

// In Vitro preset filters, shared with the peptide preset, where Is Productive never
// resolves — only the clonotype path produces it.
export const IN_VITRO_FILTER_PRIORITY: readonly PresetPriorityEntry[] = [
  { names: ["pl7.app/vdj/bindingSpecificity"] },
  { names: ["pl7.app/enrichmentQuality", "pl7.app/vdj/enrichmentQuality"] },
  { names: ["pl7.app/enrichment"], domain: { "pl7.app/enrichment/type": "max" } },
  { names: ["pl7.app/vdj/enrichment"] },
  { names: ["pl7.app/enrichment"], domain: { "pl7.app/enrichment/type": "comparison" } },
  { names: ["pl7.app/developabilityRisk", "pl7.app/vdj/developabilityRisk"] },
  { names: ["pl7.app/vdj/isProductive"] },
];

/** A priority list keyed by spec name, so a lookup costs a hash hit rather than a scan of
 *  every entry. Built once per list; a rank is a position in the authored list. */
export type PresetPriorityIndex = ReadonlyMap<
  string,
  readonly { rank: number; domain?: Record<string, string> }[]
>;

export function priorityIndex(entries: readonly PresetPriorityEntry[]): PresetPriorityIndex {
  const index = new Map<string, { rank: number; domain?: Record<string, string> }[]>();
  entries.forEach((entry, rank) =>
    entry.names.forEach((name) => {
      const claims = index.get(name);
      if (claims) claims.push({ rank, domain: entry.domain });
      else index.set(name, [{ rank, domain: entry.domain }]);
    }),
  );
  return index;
}

const IN_VIVO_RANKING_INDEX = priorityIndex(IN_VIVO_RANKING_PRIORITY);
const IN_VIVO_FILTER_INDEX = priorityIndex(IN_VIVO_FILTER_PRIORITY);
const IN_VITRO_RANKING_INDEX = priorityIndex(IN_VITRO_RANKING_PRIORITY);
const IN_VITRO_FILTER_INDEX = priorityIndex(IN_VITRO_FILTER_PRIORITY);

/** The rank `spec` holds, or `undefined` when no entry claims it — so a list is both the
 *  allowlist and the priority. First match wins: narrower entries come first. */
export function presetPriorityOf(
  spec: PColumnSpec,
  index: PresetPriorityIndex,
): number | undefined {
  return index
    .get(spec.name)
    ?.find(({ domain }) =>
      Object.entries(domain ?? {}).every(([key, value]) => spec.domain?.[key] === value),
    )?.rank;
}

/**
 * Checks if two cluster axes match by comparing their domains.
 * Used to identify which specific cluster axis is being used.
 */
export function clusterAxisDomainsMatch(axis1: AxisSpec, axis2: AxisSpec): boolean {
  // Two axes from different clustering-block versions (one prefixed, one not)
  // can never refer to the same clustering run, so require the names to be
  // identical and both be cluster-id axes.
  if (axis1.name !== axis2.name || !isClusterIdAxisName(axis1.name)) {
    return false;
  }

  if (!axis1.domain && !axis2.domain) return true;
  if (!axis1.domain || !axis2.domain) return false;

  const keys1 = Object.keys(axis1.domain);
  const keys2 = Object.keys(axis2.domain);

  if (keys1.length !== keys2.length) return false;

  return keys1.every((key) => axis1.domain![key] === axis2.domain![key]);
}

/**
 * Determines which specific cluster axes should be visible based on filter/ranking column usage.
 */
export function getVisibleClusterAxes<T extends { id: unknown; spec: { axesSpec: AxisSpec[] } }>(
  allColumns: T[],
  filterColumnIds: Set<string>,
  rankingColumnIds: Set<string>,
): AxisSpec[] {
  const visibleClusterAxes: AxisSpec[] = [];

  for (const col of allColumns) {
    const colIdStr = col.id as string;
    const isFilterOrRankColumn = filterColumnIds.has(colIdStr) || rankingColumnIds.has(colIdStr);
    if (!isFilterOrRankColumn) continue;

    for (const axis of col.spec.axesSpec) {
      if (isClusterIdAxisName(axis.name)) {
        const alreadyAdded = visibleClusterAxes.some((existingAxis) =>
          clusterAxisDomainsMatch(existingAxis, axis),
        );
        if (!alreadyAdded) {
          visibleClusterAxes.push(axis);
        }
      }
    }
  }

  return visibleClusterAxes;
}

/**
 * Builds a host-driven {@link ColumnsCollection} over the upstream result pool
 * and computes column metadata (scores, defaults, presets).
 *
 * The returned `collection` is the shared base (result pool minus File-typed
 * columns); callers run their own `discover({ anchors: { main: anchorSpec } })`
 * against it with the mode/selectors they need. `anchorSpec` is exposed so those
 * callers don't refetch it.
 *
 * Relies on the ambient render ctx (set during output evaluation) for
 * `Column` / `ColumnsCollection` resolution — no `ctx` argument needed.
 */
export function buildCollection(
  inputAnchor: PlRef | undefined,
  inputFilter?: PlRef,
):
  | {
      collection: ColumnsCollection;
      anchorSpec: PColumnSpec;
      meta: ColumnsMeta;
      sampleAxisName: string;
      /**
       * A score's linker is still resolving, so the defaults and presets in `meta` may lack it.
       * Outputs that publish them withhold until it settles: defaults are applied once, and a
       * score arriving later would never reach them.
       */
      scoresPending: boolean;
    }
  | undefined {
  if (!inputAnchor) return undefined;

  const anchorSpec = getSpecByRef(inputAnchor);
  if (!anchorSpec) return undefined;

  const sampleAxisName = anchorSpec.axesSpec[0].name;

  // Host-driven base: the whole upstream result pool. Linker columns are
  // kept in the source so anchored discovery can traverse them; they're dropped
  // from results (along with label/cluster-mapping/per-sample columns) host-side
  // via `discoveryExcludeSelectors`. Only File / lead-selection-produced survive
  // to the `isSelectableMatch` post-filter.
  const collection = ColumnsCollection(["result_pool"]);

  // Use the full 2-axis input anchor as the discovery anchor. The anchored ID
  // deriver keys idx:0=sampleId, idx:1=clonotypeKey — matching the workflow's
  // `addAnchor("main", inputAnchor)` reference frame — so discovered column ids
  // resolve correctly in bundleBuilder.
  // Per-sample-linked variants go before the dedup, so a column also reachable another way
  // keeps that way.
  const allMatches = dedupByLeafId(
    withoutPerSampleLinked(
      collection
        .discover({
          anchors: { main: anchorSpec },
          ...ANCHORED_DISCOVERY,
          exclude: discoveryExcludeSelectors(sampleAxisName),
        })
        .getColumns(),
      sampleAxisName,
    ),
  ).filter(isSelectableMatch);

  // Scores seed the default filters and every preset. A score qualifies when it resolves to
  // one value per anchor record, directly or through the anchor's own links (clusters,
  // lineages). Columns of another dataset never do: its records are absent from part of the
  // anchor, and a default filter on them drops that part at the first selection stage.
  let scoresPending = false;
  const scores = allMatches.filter((c) => {
    const spec = c.getSpec();
    if (spec.annotations?.[Annotation.IsScore] !== "true") return false;
    // A linker still resolving cannot be classified yet, and the whole set waits for it (see
    // `scoresPending`). One that is gone for good drops its score.
    let linkerSpecs: PColumnSpec[];
    try {
      linkerSpecs = collectLinkerColumns(c).map((l) => l.getSpec());
    } catch {
      // The SDK throws the same error for both; the status tells them apart.
      if (collectLinkerIds(c).some((id) => DataColumn.getStatusById(id) === "resolving"))
        scoresPending = true;
      return false;
    }
    return (
      isKeyedByAnchorRecords(spec, linkerSpecs, anchorSpec) &&
      !isFromAnotherDataset(spec, linkerSpecs, anchorSpec)
    );
  });

  // Compute defaults and presets, from the scores this run may default to (see defaultsForSubset).
  const defaultCandidates = defaultsForSubset(
    scores,
    inputFilter && anchorInitializedId(inputFilter),
  );
  const defaultFilters = computeDefaultFilters(defaultCandidates, inputAnchor);
  const presets = computePresets(defaultCandidates, defaultFilters, inputAnchor, anchorSpec);

  return {
    collection,
    anchorSpec,
    sampleAxisName,
    scoresPending,
    meta: {
      allMatches,
      scores,
      ...presets,
    },
  };
}

function computeDefaultFilters(scores: ColumnRecipe[], anchorRef: PlRef): PlTableFiltersDefault[] {
  const defaultFilters: PlTableFiltersDefault[] = [];

  for (const score of scores) {
    const spec = score.getSpec();
    const valueString = spec.annotations?.[Annotation.Score.DefaultCutoff];
    if (valueString === undefined) continue;

    if (spec.valueType === "String") {
      try {
        const value = JSON.parse(valueString) as string[];
        if (!Array.isArray(value)) {
          // invalid string filter — skip silently (console unavailable in model sandbox)
          continue;
        }
        const isDiscreteFilter = spec.annotations?.[Annotation.IsDiscreteFilter] === "true";
        const hasDiscreteValues = !!spec.annotations?.[Annotation.DiscreteValues];
        if (isDiscreteFilter && hasDiscreteValues && value.length > 0) {
          defaultFilters.push({
            column: matchToColumnId(score, anchorRef),
            default: { type: "string_in", reference: JSON.stringify(value) },
          });
        } else {
          defaultFilters.push({
            column: matchToColumnId(score, anchorRef),
            default: { type: "string_equals", reference: value[0] },
          });
        }
      } catch {
        // invalid string filter — skip silently (console unavailable in model sandbox)
        continue;
      }
    } else {
      try {
        // Assuming non-String valueType implies a number
        const numericValue = parseFloat(valueString);
        if (isNaN(numericValue)) {
          // invalid numeric value — skip silently (console unavailable in model sandbox)
          continue;
        }

        const direction = spec.annotations?.[Annotation.Score.RankingOrder] ?? "increasing";
        if (direction !== "increasing" && direction !== "decreasing") {
          // invalid ranking order — skip silently (console unavailable in model sandbox)
          continue;
        }

        defaultFilters.push({
          column: matchToColumnId(score, anchorRef),
          default: {
            type:
              direction === "increasing"
                ? "number_greaterThanOrEqualTo"
                : "number_lessThanOrEqualTo",
            reference: numericValue,
          },
        });
      } catch {
        // invalid numeric value — skip silently (console unavailable in model sandbox)
        continue;
      }
    }
  }

  return defaultFilters;
}

/** Which pipeline produced the anchor's records. */
export type RecordSource = "peptide" | "amplicon" | "vdj" | "unknown";

/**
 * Which pipeline produced the anchor's records, from the run-id key on its record axis:
 *
 *   pl7.app/peptide/extractionRunId      peptide-extraction
 *   pl7.app/repertoire/extractionRunId   synthetic-repertoire-profiler
 *   pl7.app/vdj/clonotypingRunId         MiXCR, and import-vdj-data's imported sets
 *
 * Reads the domain, not the axis name: clonotypeKey and scClonotypeKey are migrating to
 * pl7.app/variantKey, after which the name discriminates nothing. The axis-name checks below are
 * a fallback for producers that have not migrated yet.
 *
 * Does not say how a receptor dataset arrived. Uploaded sequences and MiXCR output are both
 * `vdj`. Whether specific columns exist is a separate question — see {@link hasGeneCalls}.
 */
export function recordSource(anchorSpec: PColumnSpec): RecordSource {
  const keyAxis = anchorSpec.axesSpec[1];
  if (keyAxis === undefined) return "unknown";

  const domain = keyAxis.domain ?? {};
  if (domain["pl7.app/peptide/extractionRunId"] !== undefined) return "peptide";
  if (domain["pl7.app/repertoire/extractionRunId"] !== undefined) return "amplicon";
  if (domain["pl7.app/vdj/clonotypingRunId"] !== undefined) return "vdj";

  // Producers that predate the run-id convention.
  if (
    keyAxis.name === "pl7.app/vdj/clonotypeKey" ||
    keyAxis.name === "pl7.app/vdj/scClonotypeKey"
  ) {
    return "vdj";
  }

  return "unknown";
}

/** True for the two producers whose records are peptides or synthetic variants, not receptors. */
export function isPeptideOrAmplicon(anchorSpec: PColumnSpec): boolean {
  const source = recordSource(anchorSpec);
  return source === "peptide" || source === "amplicon";
}

/**
 * Whether the dataset carries V/J gene calls — needed by CDR3 V Spectratype, V/J Gene Usage and
 * Kabat renumbering.
 *
 * Separate from {@link recordSource} on purpose: an uploaded set and a MiXCR set are both `vdj`,
 * but only MiXCR's has gene calls.
 *
 * TEMPORARY. This infers from the axis, and no variantKey producer emits gene calls today. When
 * MiXCR migrates to that axis this returns false for MiXCR too and both sections silently
 * disappear. Nothing structural separates the cases then — same axis name, same
 * clonotypingRunId — so replace it with a result-pool query for the gene columns.
 */
export function hasGeneCalls(anchorSpec: PColumnSpec): boolean {
  return anchorSpec.axesSpec[1]?.name !== "pl7.app/variantKey";
}

function computePresets(
  scores: ColumnRecipe[],
  defaultFilters: PlTableFiltersDefault[],
  anchorRef: PlRef,
  anchorSpec: PColumnSpec,
): Omit<ColumnsMeta, "allMatches" | "scores"> {
  // Named for the preset, not the data: the preset is called "peptide" and amplicon datasets use
  // it too. A variable called isPeptide here would claim something false about amplicon.
  const usesPeptidePreset = isPeptideOrAmplicon(anchorSpec);

  // The Repertoire Score (repertoire-score block), when present upstream, is the
  // In Vivo preset's primary ranking — rank 0 of IN_VIVO_RANKING_PRIORITY.
  const hasRepertoireScore = scores.some((s) => s.getSpec().name === REPERTOIRE_SCORE_COLUMN_NAME);

  const isEnrichmentColumn = (name: string) =>
    name.startsWith("pl7.app/enrichment") || name.startsWith("pl7.app/vdj/enrichment");
  const hasEnrichmentScores = scores.some((s) => isEnrichmentColumn(s.getSpec().name));

  // Peptide and amplicon anchors always auto-select the peptide preset, regardless of which
  // score columns are upstream.
  const detectedPreset: WorkflowPreset | undefined = usesPeptidePreset
    ? "peptide"
    : hasRepertoireScore
      ? "in-vivo"
      : hasEnrichmentScores
        ? "in-vitro"
        : undefined;

  // Every non-String score, in discovery order. Each preset's list then decides which of
  // these it starts with and in what order. The raw SHM mutation columns drop out when the
  // Repertoire Score is present, since it subsumes them.
  const defaultRankingOrder: RankingOrder[] = scores
    .filter((s) => s.getSpec().valueType !== "String")
    .filter((s) => !hasRepertoireScore || !IN_VIVO_MUTATION_COLUMNS.has(s.getSpec().name))
    .map((s) => ({
      id: `default-rank-${s.id}`,
      value: matchToColumnId(s, anchorRef),
      rankingOrder:
        (s.getSpec().annotations?.[Annotation.Score.RankingOrder] as "increasing" | "decreasing") ??
        "decreasing",
      weight: DEFAULT_RANKING_WEIGHT,
      isExpanded: false,
    }));

  // Each preset intersects discovery-driven defaults with its own priority list, which fixes
  // both which criteria it starts with and their order.
  const specByColumnId = new Map<PObjectId | undefined, PColumnSpec>(
    scores.map((s) => [matchToColumnId(s, anchorRef).column, s.getSpec()]),
  );

  /** The rows a preset's list claims, in that list's order. Within one rank, by label —
   *  several per-comparison fold changes read in label order. */
  const ordered = <T>(
    rows: readonly T[],
    columnIdOf: (row: T) => PObjectId | undefined,
    index: PresetPriorityIndex,
  ): T[] =>
    rows
      .flatMap((row) => {
        const id = columnIdOf(row);
        const spec = specByColumnId.get(id);
        if (spec === undefined) return [];
        const rank = presetPriorityOf(spec, index);
        return rank === undefined
          ? []
          : [{ row, rank, label: readAnnotation(spec, Annotation.Label) ?? "", id: id ?? "" }];
      })
      // The id settles rows that match on both.
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          a.label.localeCompare(b.label) ||
          (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
      )
      .map(({ row }) => row);

  const rankingOrderFor = (priority: PresetPriorityIndex) =>
    ordered(defaultRankingOrder, (r) => r.value?.column, priority);

  /** A preset's default filters. An entry carrying its own `default` overrides the column's
   *  cutoff, and reaches columns that have none and so never entered `defaultFilters`. */
  const filtersFor = (
    priority: readonly PresetPriorityEntry[],
    index: PresetPriorityIndex,
  ): PlTableFiltersDefault[] => {
    const supplied = priority.flatMap((entry, rank) => {
      const override = entry.default;
      if (override === undefined) return [];
      return scores
        .filter((score) => presetPriorityOf(score.getSpec(), index) === rank)
        .map((score) => ({
          column: matchToColumnId(score, anchorRef),
          default: { ...override },
        }));
    });
    const overridden = new Set(supplied.map((f) => f.column.column));
    const fromCutoffs = defaultFilters.filter((f) => !overridden.has(f.column.column));
    return ordered([...supplied, ...fromCutoffs], (f) => f.column.column, index);
  };

  const inVitroDefaults = {
    rankingOrder: rankingOrderFor(IN_VITRO_RANKING_INDEX),
    filters: filtersFor(IN_VITRO_FILTER_PRIORITY, IN_VITRO_FILTER_INDEX),
  };

  const inVivoDefaults = {
    rankingOrder: rankingOrderFor(IN_VIVO_RANKING_INDEX),
    filters: filtersFor(IN_VIVO_FILTER_PRIORITY, IN_VIVO_FILTER_INDEX),
  };

  return {
    hasRepertoireScore,
    hasEnrichmentScores,
    detectedPreset,
    inVivoDefaults,
    inVitroDefaults,
    // Peptide carries the same metrics as In Vitro, so it takes the same lists.
    inPeptideDefaults: inVitroDefaults,
  };
}

/** Subtitle shown when the user has not set a custom block label. */
export function defaultSubtitle(data: Pick<BlockData, "input" | "subtitleLabel">): string {
  if (getInputAnchorRef(data) === undefined) return "Select dataset";
  return data.subtitleLabel ?? "";
}

/** The anchor and preset halves of a stored defaults-init slot, still unparsed. */
function initializedSlotParts(stored: unknown): { anchor: string; preset: string } | undefined {
  if (typeof stored === "string") {
    const separator = stored.lastIndexOf("::");
    if (separator < 0) return { anchor: stored, preset: "none" };
    return { anchor: stored.slice(0, separator), preset: stored.slice(separator + 2) };
  }
  if (typeof stored !== "object" || stored === null) return undefined;
  if (!("anchor" in stored) || !("preset" in stored)) return undefined;
  const { anchor, preset } = stored;
  return typeof anchor === "string" && typeof preset === "string" ? { anchor, preset } : undefined;
}
