import strings from "@milaboratories/strings";
import type {
  ColumnRecipe,
  InferHrefType,
  InferOutputsType,
  PColumn,
  PColumnDataUniversal,
  PColumnIdAndSpec,
  PlRef,
  PObjectSpec,
  PTableSorting,
  RelaxedColumnSelector,
  RenderCtx,
  TreeNodeAccessor,
} from "@platforma-sdk/model";
import {
  Annotation,
  BlockModelV3,
  buildDatasetOptions,
  canonicalizeJson,
  ColumnsCollection,
  createPFrameForGraphs,
  createPlDataTableV3,
  dedupColumns,
  deriveRecipeOptions,
  extractPObjectId,
  isDataColumn,
  isPColumnSpec,
  isPlRef,
  parseJsonSafely,
  readAnnotationJson,
  type PObjectId,
} from "@platforma-sdk/model";
import {
  buildCollection,
  CLUSTER_ID_AXIS_NAMES,
  defaultSubtitle,
  exactMatch,
  getInputAnchorRef,
  getInputFilterRef,
  getSpecByRef,
  hasGeneCalls,
  isClusterIdAxisName,
  anchorInitializedId,
  defaultClusteringSubset,
  inputKeyOf,
  inputSubsetOf,
  isPeptideOrAmplicon,
  isPresenceOnlyColumn,
  ANCHORED_DISCOVERY,
  isProducedByLeadSelection,
  perSampleColumnSelector,
  withoutPerSampleLinkers,
  isRankableMatch,
  isUsableRankingWeight,
  MAX_RANKING_WEIGHT,
  MIN_RANKING_WEIGHT,
  rankingLevelLabels,
  rankingLevelOf,
  readInitializedForAnchor,
  recordSource,
  matchToColumnId,
} from "./util";
import { kind } from "@platforma-open/milaboratories.top-antibodies.kind";
import {
  convertFilterUI,
  convertRankingOrderUI,
  convertRankingOrderUIForParams,
} from "./converters";
import { blockDataModel } from "./dataModel";
import type { BlockArgs, BlockData } from "./types";

export * from "./types";
export * from "./converters";
export {
  anchorInitializedId,
  DEFAULT_RANKING_WEIGHT,
  defaultSubtitle,
  getInputAnchorRef,
  getInputFilterRef,
  inputKeyOf,
  isUsableRankingWeight,
  MAX_RANKING_WEIGHT,
  MIN_RANKING_WEIGHT,
  normalizeWeights,
  rankingWeightError,
} from "./util";
export type { RankingLevel } from "./util";
export { blockDataModel } from "./dataModel";
export type Href = InferHrefType<typeof platforma>;
export type BlockOutputs = InferOutputsType<typeof platforma>;

// Display selectors for the main table (host-side `ColumnSelector`s — the V3
// replacement for the old `(spec) => boolean` display lambdas).

/** Label column keyed by exactly one clonotype/variant key axis. Omitting
 *  `partialAxesMatch` requires the exact axis set, i.e. `axesSpec.length === 1`. */
const LABEL_KEY_AXIS_SELECTORS: RelaxedColumnSelector[] = [
  "pl7.app/vdj/clonotypeKey",
  "pl7.app/vdj/scClonotypeKey",
  "pl7.app/variantKey",
].map((axisName) => ({
  name: exactMatch(Annotation.Label),
  axes: [{ name: exactMatch(axisName) }],
}));

/** Amino-acid main-sequence columns (VDJ assembling feature or peptide assembling feature). */
const AA_MAIN_SEQUENCE_SELECTORS: RelaxedColumnSelector[] = [
  {
    domain: { [Annotation.Alphabet]: "aminoacid" },
    annotations: {
      [Annotation.VDJ.IsAssemblingFeature]: "true",
      [Annotation.VDJ.IsMainSequence]: "true",
    },
  },
  {
    domain: { [Annotation.Alphabet]: "aminoacid" },
    // Peptide assembling-feature keys have no `Annotation.*` constant yet.
    annotations: {
      "pl7.app/isAssemblingFeature": "true",
      "pl7.app/isMainSequence": "true",
    },
  },
];

/** Clone-to-cluster mapping columns (matched by column name), always hidden. */
const CLUSTER_ID_SELECTORS: RelaxedColumnSelector[] = [...CLUSTER_ID_AXIS_NAMES].map((name) => ({
  name: exactMatch(name),
}));

// Internal columns to be hidden from the table
const OWN_PLUMBING_SELECTORS: RelaxedColumnSelector[] = [
  { name: exactMatch("pl7.app/selectionStage") },
  { name: exactMatch("pl7.app/lead-selection") },
];

/**
 * Adapt column recipes to `PColumn`s for the helpers that still take
 * materialised `PColumn[]` and have no id form (`getRelatedColumns`,
 * `createPFrameForGraphs`, `PColumnIdAndSpec`).
 *
 * Only bare leaves qualify: `PColumn.id` is typed `PObjectId`, which no wrapper
 * recipe carries — hence `isDataColumn` rather than `hasReachableData`, which
 * also admits spec-overrides over a leaf. Deduped by id: these lists travel as
 * block columns, and a repeated id aborts the collection scan inside
 * `getRelatedColumns`.
 */
function toGraphColumns(recipes: ColumnRecipe[]): PColumn<undefined | PColumnDataUniversal>[] {
  return dedupColumns(
    recipes.filter(isDataColumn).map((c) => ({ id: c.id, spec: c.getSpec(), data: c.getData() })),
    (c) => c.id,
    (c) => c.spec,
  );
}

/** {@link toGraphColumns} over a single block-output accessor; `undefined` when absent. */
function accessorGraphColumns(
  accessor: TreeNodeAccessor | undefined,
): PColumn<undefined | PColumnDataUniversal>[] | undefined {
  if (!accessor) return undefined;
  return toGraphColumns(ColumnsCollection([accessor]).getColumns());
}

function umapPoolColumns(
  ctx: RenderCtx<BlockArgs, BlockData>,
): PColumn<undefined | PColumnDataUniversal>[] | undefined {
  const clonotypeAxisName = getSpecByRef(getInputAnchorRef(ctx.data))?.axesSpec[1]?.name;
  if (clonotypeAxisName === undefined) return undefined;

  const umap = ColumnsCollection(["result_pool"])
    .filter({
      include: {
        name: "^pl7\\.app/umap[12]$",
        axes: [{ name: exactMatch(clonotypeAxisName) }],
      },
    })
    .getColumns();
  if (umap.length === 0) return undefined;

  return toGraphColumns(umap);
}

/**
 * Ids of the columns that join the UMAP projection, discovered once per UMAP
 * column and unioned, so a second clonotype-space block keyed on its own axis
 * still contributes.
 *
 * Anchors are specs, never ids, so the pool's own copy of a UMAP column cannot
 * collide with one handed in here.
 */
function umapRelatedIds(umap: PColumn<undefined | PColumnDataUniversal>[]) {
  return [
    ...new Set(
      umap.flatMap((c) =>
        ColumnsCollection()
          .discover({
            mode: "enrichment",
            maxHops: 4,
            anchors: { main: c.spec },
            exclude: [
              { annotations: { [Annotation.HideDataFromUi]: exactMatch("true") } },
              { annotations: { [Annotation.HideDataFromGraphs]: exactMatch("true") } },
            ],
          })
          .getColumnIds(),
      ),
    ),
  ];
}

function sampledRowsGraphColumns(
  ctx: RenderCtx<BlockArgs, BlockData>,
): PColumn<undefined | PColumnDataUniversal>[] | undefined {
  return accessorGraphColumns(
    ctx.outputs?.resolve({
      field: "sampledRows",
      assertFieldType: "Input",
      allowPermanentAbsence: true,
    }),
  );
}

export const platforma = BlockModelV3.create({ dataModel: blockDataModel, kind })

  // Inverse of `init` — the same fields, projected back out for template export.
  // The ranking and filter entries travel: `relocateBlockIds` points every
  // column identifier they carry at the blocks of the project being built
  // before the kind's parser or `init` ever see them. They go out through the
  // same converters the args lambda uses, so the per-row UI extras (`id`,
  // `isExpanded`) stay behind.
  //
  // View state — the table, the four graphs, the alignment model — never
  // crosses, nor does `inVivoScoreRemovedNotice`, which a migration sets for the
  // stored projects it affected and not for a project built here. The two
  // `…InitializedForAnchor` slots do cross, and they carry their weight: each
  // holds a bare stringified anchor beside the preset it was applied under, so
  // relocation rewrites the anchor while leaving the preset alone, and the
  // applied block recognizes the ranking and filter lists above as already
  // applied instead of replacing them with the landing dataset's defaults.
  // They go out through `readInitializedForAnchor`, so a slot still stored as
  // the old joined string leaves split, in the shape the kind accepts.
  .templateParams((data) => ({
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
  }))

  .args<BlockArgs>((data) => {
    const inputAnchor = getInputAnchorRef(data);
    if (inputAnchor === undefined) throw new Error("No input anchor");
    if (data.topClonotypes === undefined) throw new Error("No top clonotypes");

    const rankingOrder = convertRankingOrderUI(data.rankingOrder, data.rankingMode);
    if (rankingOrder.some((order) => order.value === undefined))
      throw new Error("Incomplete ranking order");
    // Throwing here is what disables Run: the field's own bounds are advisory. Only in
    // `balanced` mode, where weights are shown and used.
    if (
      data.rankingMode === "balanced" &&
      !data.rankingOrder.every((row) => isUsableRankingWeight(row.weight))
    )
      throw new Error(
        `Ranking weights must be above ${MIN_RANKING_WEIGHT} and at most ${MAX_RANKING_WEIGHT}`,
      );
    const filters = convertFilterUI(data.filters);
    if (filters.some((filter) => filter.value === undefined)) throw new Error("Incomplete filters");

    return {
      customBlockLabel: data.customBlockLabel,
      inputAnchor,
      inputFilter: getInputFilterRef(data),
      topClonotypes: data.topClonotypes,
      rankingMode: data.rankingMode,
      rankingOrder,
      filters,
      kabatNumbering: data.kabatNumbering,
      diversificationColumn: data.diversificationColumn,
    };
  })

  // Dataset picker entries. Primary accepts any anchor column whose row axis
  // is clonotypeKey, scClonotypeKey, or variantKey — the three modalities
  // this block supports. After building, drop filter entries that came from
  // *this* block instance (matched by `ref.blockId` against the
  // workflow-exposed `selfBlockId`) — otherwise every completed run would
  // surface its own sampled subset as a filter on the next configuration.
  // Filter entries from *other* lead-selection instances are kept.
  .output("datasetOptions", (ctx) => {
    const opts = buildDatasetOptions(ctx, {
      primary: (spec: PObjectSpec): boolean => {
        if (!isPColumnSpec(spec)) return false;
        if (spec.annotations?.[Annotation.IsAnchor] !== "true") return false;
        if (spec.axesSpec.length < 2) return false;
        if (spec.axesSpec[0]?.name !== "pl7.app/sampleId") return false;
        const rowAxis = spec.axesSpec[1]?.name;
        return (
          rowAxis === "pl7.app/vdj/clonotypeKey" ||
          rowAxis === "pl7.app/vdj/scClonotypeKey" ||
          rowAxis === "pl7.app/variantKey"
        );
      },
      // `pl7.app/isSubset` also marks presence-only columns; any of them can scope the dataset.
      // A tag picked here is left out of the filter list.
      filter: isPColumnSpec,
    });
    if (!opts) return opts;

    // selfBlockId only exists once the block has produced outputs at least
    // once. Before that there are no self-filter entries to drop anyway.
    // Not-ready-safe read — getDataAsJson throws mid-run here on remote backends (MILAB-6318).
    const selfBlockId = ctx.outputs
      ?.resolve({
        field: "selfBlockId",
        assertFieldType: "Input",
        allowPermanentAbsence: true,
      })
      ?.getDataAsJsonOrUndefined<string>();
    if (selfBlockId === undefined) return opts;

    return opts.map((opt) => {
      const filtered = opt.filters?.filter((f) => f.ref.blockId !== selfBlockId);
      return {
        ...opt,
        filters: filtered && filtered.length > 0 ? filtered : undefined,
      };
    });
  })

  .output("inputAnchorSpec", (ctx) => {
    return getSpecByRef(getInputAnchorRef(ctx.data));
  })

  // Whether the input's (see inputKeyOf) dataset spec is in the pool yet; not ready while the
  // dataset is still being produced upstream. Carries the input it was computed for: like every
  // output it lags a dataset switch, and only a verdict about the current input counts.
  .output("inputStatus", (ctx) => {
    const inputAnchor = getInputAnchorRef(ctx.data);
    const inputKey = inputKeyOf(inputAnchor, getInputFilterRef(ctx.data));
    if (inputKey === undefined) return undefined;
    return { inputKey, ready: getSpecByRef(inputAnchor) !== undefined };
  })

  .output("isPeptide", (ctx): boolean => {
    const keyAxis = getSpecByRef(getInputAnchorRef(ctx.data))?.axesSpec[1];
    if (keyAxis?.name !== "pl7.app/variantKey") return false;
    const domain = keyAxis.domain ?? {};
    const declared = domain["pl7.app/modality"];
    if (declared === "vdj" || declared === "amplicon") return false;
    if (domain["pl7.app/peptide/extractionRunId"] !== undefined) return true;
    if (domain["pl7.app/repertoire/extractionRunId"] !== undefined) return false;
    if (domain["pl7.app/vdj/clonotypingRunId"] !== undefined) return false;
    return true;
  })

  .output("modality", (ctx) => {
    const spec = getSpecByRef(getInputAnchorRef(ctx.data));
    if (!spec) return undefined;
    // Two values only, so "peptide" is the umbrella for both non-receptor producers —
    // synthetic-repertoire-profiler included. The UI reads the axis domain separately when it
    // needs to say "Variant" rather than "Peptide". Everything else, imported sets included,
    // is a receptor dataset.
    return isPeptideOrAmplicon(spec) ? "peptide" : "antibody_tcr";
  })

  // Combined filter config - options and defaults together for atomic updates
  .output("filterConfig", (ctx) => {
    const inputAnchor = getInputAnchorRef(ctx.data);
    const inputFilter = getInputFilterRef(ctx.data);
    const result = buildCollection(inputAnchor, inputFilter);
    // Withheld while a score's linker resolves: its defaults would be applied without it.
    if (!result || result.scoresPending) return undefined;

    // The subset picked as the dataset filter already scopes the whole run, so it is not offered
    // again as a filter here.
    const datasetFilterId = inputFilter && anchorInitializedId(inputFilter);
    const isDatasetFilter = (c: ColumnRecipe) =>
      datasetFilterId !== undefined && extractPObjectId(c.id) === datasetFilterId;

    const filterableMatches = result.meta.allMatches.filter((c) => !isDatasetFilter(c));

    const options = deriveRecipeOptions(filterableMatches, { includeNativeLabel: true }).map(
      ({ recipe: c, label, linkHint }) => {
        const spec = c.getSpec();
        return {
          label,
          linkHint,
          value: matchToColumnId(c, inputAnchor!),
          // FilterCard reads `option.column.spec` to pick the filter control.
          column: { id: c.id, spec },
          // The card has no anchor spec, so the model decides.
          presenceOnly: isPresenceOnlyColumn(spec, result.anchorSpec),
        };
      },
    );

    return {
      options,
      // The input these defaults were computed for (see inputKeyOf).
      inputKey: inputKeyOf(inputAnchor, inputFilter),
      inVivoDefaults: result.meta.inVivoDefaults.filters,
      inVitroDefaults: result.meta.inVitroDefaults.filters,
      inPeptideDefaults: result.meta.inPeptideDefaults.filters,
    };
  })

  // Combined ranking config - options and defaults together for atomic updates
  .output("rankingConfig", (ctx) => {
    const inputAnchor = getInputAnchorRef(ctx.data);
    const inputFilter = getInputFilterRef(ctx.data);
    const result = buildCollection(inputAnchor, inputFilter);
    // Withheld while a score's linker resolves: its defaults would be applied without it.
    if (!result || result.scoresPending) return undefined;

    // The filterable matches minus String columns, which cannot be ranked.
    // `isRankableMatch` excludes presence-only columns. The test needs the anchor, so it
    // cannot run host-side.
    const rankedColumnIds = new Set<PObjectId>(
      ctx.data.rankingOrder.flatMap((r) => (r.value ? [r.value.column] : [])),
    );

    const rankableMatches = result.meta.allMatches
      .filter((c) => c.getSpec().valueType !== "String")
      .filter((c) => isRankableMatch(c, result.anchorSpec, rankedColumnIds));

    // Which metrics move whole clusters and which reorder within one, and what each level is
    // called for this dataset. The card has no anchor spec, so the model decides.
    const levelLabels = rankingLevelLabels(result.anchorSpec);
    const levelGroups = {
      cluster: `${levelLabels.cluster} metrics`,
      clonotype: `${levelLabels.clonotype} metrics`,
    };

    const options = deriveRecipeOptions(rankableMatches, { includeNativeLabel: true }).map(
      ({ recipe: c, label, linkHint }) => ({
        label,
        linkHint,
        value: matchToColumnId(c, inputAnchor!),
        // What PlDropdown buckets the option list by, so picking a column shows which metrics act
        // on whole clusters and which reorder within one.
        group: levelGroups[rankingLevelOf(c.getSpec(), result.anchorSpec)],
      }),
    );

    return {
      options,
      levelLabels,
      // See filterConfig.
      inputKey: inputKeyOf(inputAnchor, inputFilter),
      inVivoDefaults: result.meta.inVivoDefaults.rankingOrder,
      inVitroDefaults: result.meta.inVitroDefaults.rankingOrder,
      inPeptideDefaults: result.meta.inPeptideDefaults.rankingOrder,
    };
  })

  .outputWithStatus("pf", (ctx) => {
    const anchor = getInputAnchorRef(ctx.data);
    if (!anchor) return undefined;

    const result = buildCollection(anchor);
    if (!result) return undefined;

    // Restrict MSA to columns sharing the input-anchor clonotype axis (main
    // dataset only). Cross-axis SC columns are excluded so PFrame never has
    // to join disjoint axes for MSA. Also drop per-sample columns (axis set
    // contains sampleAxis) — they'd duplicate rows in the alignment.
    const anchorClonotypeAxisName = result.anchorSpec.axesSpec[1]?.name;
    if (!anchorClonotypeAxisName) return undefined;

    // Every constraint is host-side: must carry the anchor clonotype axis, must
    // NOT carry the per-sample axis, and linker / hide-from-ui / hide-from-graph
    // columns are excluded (the hide-* annotations are StringifiedJson<boolean>,
    // so an exact "true" match is faithful). With no JS predicate left we take
    // ids straight from the host — zero spec round-trips. Set-dedup the ids since
    // the same leaf can surface via multiple paths; createPFrame drops exact
    // repeats itself.
    const msaIds = result.collection
      .discover({
        anchors: { main: result.anchorSpec },
        ...ANCHORED_DISCOVERY,
        include: { axes: [{ name: exactMatch(anchorClonotypeAxisName) }], partialAxesMatch: true },
        exclude: [
          { annotations: { [Annotation.IsLinkerColumn]: "true" } },
          perSampleColumnSelector(result.sampleAxisName),
          { annotations: { [Annotation.HideDataFromUi]: exactMatch("true") } },
          { annotations: { [Annotation.HideDataFromGraphs]: exactMatch("true") } },
        ],
      })
      .getColumnIds();

    return ctx.createPFrame([...new Set(msaIds)]);
  })
  // Use the cdr3LengthsCalculated cols
  .outputWithStatus("spectratypePf", (ctx) => {
    const pCols = accessorGraphColumns(
      ctx.outputs?.resolve({
        field: "cdr3VspectratypePf",
        assertFieldType: "Input",
        allowPermanentAbsence: true,
      }),
    );
    if (pCols === undefined) return undefined;

    return createPFrameForGraphs(ctx, pCols);
  })

  // Use the cdr3LengthsCalculated cols
  .outputWithStatus("vjUsagePf", (ctx) => {
    const pCols = accessorGraphColumns(
      ctx.outputs?.resolve({
        field: "vjUsagePf",
        assertFieldType: "Input",
        allowPermanentAbsence: true,
      }),
    );
    if (pCols === undefined) return undefined;

    return createPFrameForGraphs(ctx, pCols);
  })

  .outputWithStatus("selectionStagePf", (ctx) => {
    const pCols = accessorGraphColumns(
      ctx.outputs?.resolve({
        field: "selectionStagePf",
        assertFieldType: "Input",
        allowPermanentAbsence: true,
      }),
    );
    if (pCols === undefined) return undefined;

    return createPFrameForGraphs(ctx, pCols);
  })

  .outputWithStatus("table", (ctx) => {
    const anchor = ctx.activeArgs?.inputAnchor;
    if (!anchor) return undefined;

    // Don't render table until workflow has been executed
    if (!ctx.outputs) return undefined;

    const anchorSpec = getSpecByRef(anchor);
    if (!anchorSpec) return undefined;

    // Resolve the sampledRows output
    const sampledRowsAccessor = ctx.outputs.resolve({
      field: "sampledRows",
      assertFieldType: "Input",
      allowPermanentAbsence: true,
    });
    if (!sampledRowsAccessor) return undefined;

    const sampledRowsCollection = ColumnsCollection([sampledRowsAccessor]);

    // Don't render table if sampledRows aren't finalized
    if (!sampledRowsCollection.isFinal()) return undefined;

    // Use lead-selection column as anchor — it has [clonotypeKey] axis only,
    // so the inner join core is keyed by clonotypeKey (no sampleId duplication).
    const leadSelectionCol = sampledRowsCollection
      .filter({ include: { name: [{ type: "exact", value: "pl7.app/lead-selection" }] } })
      .getColumns()[0];
    if (!leadSelectionCol) return undefined;
    const leadSelectionSpec = leadSelectionCol.getSpec();

    // Verify sampledRows belong to current inputAnchor by checking axes
    const clonotypeAxisMatches = leadSelectionSpec.axesSpec.some(
      (axis) => JSON.stringify(axis) === JSON.stringify(anchorSpec.axesSpec[1]),
    );
    if (!clonotypeAxisMatches) return undefined;

    // One row per selected clonotype: per-sample columns and the linkers that lead
    // to them stay out, as in the filter and ranking options (see
    // `perSampleColumnSelector`).
    const sampleAxisName = anchorSpec.axesSpec[0].name;
    const poolDiscovered = withoutPerSampleLinkers(ColumnsCollection(), sampleAxisName)
      .discover({
        anchors: { main: leadSelectionSpec },
        ...ANCHORED_DISCOVERY,
        exclude: perSampleColumnSelector(sampleAxisName),
      })
      .getColumns()
      .filter((c) => {
        const spec = c.getSpec();
        return !isProducedByLeadSelection(spec);
      });

    const primaryColumns = poolDiscovered.filter((c) => c.id === leadSelectionCol.id);
    const secondaryColumns = poolDiscovered.filter((c) => c.id !== leadSelectionCol.id);

    // Build filter/ranking display signatures. The selected filter/ranking
    // columns are given ordering priority and forced visible. Matched by
    // spec signature (name + domain) via selectors, since display rules receive
    // specs, not ids. Args carry leaf ids (see ScopedColumnId.column), so the
    // discovered recipes are reduced to their leaf before comparing.
    const filterColumnIds = new Set<string>(
      ctx.activeArgs?.filters
        .filter((f) => f.value?.column !== undefined)
        .map((f) => f.value!.column as string),
    );
    const rankingColumnIds = new Set<string>(
      ctx.activeArgs?.rankingOrder
        .filter((r) => r.value?.column !== undefined)
        .map((r) => r.value!.column as string),
    );
    const kabatEnabled = ctx.activeArgs?.kabatNumbering ?? false;

    const collectionResult = buildCollection(anchor);
    const filterRankSignatures = new Map<
      string,
      { name: string; domain?: Record<string, string> }
    >();
    if (collectionResult) {
      for (const m of collectionResult.meta.allMatches) {
        const idStr = extractPObjectId(m.id) as string;
        if (filterColumnIds.has(idStr) || rankingColumnIds.has(idStr)) {
          const spec = m.getSpec();
          filterRankSignatures.set(canonicalizeJson({ name: spec.name, domain: spec.domain }), {
            name: spec.name,
            domain: spec.domain,
          });
        }
      }
    }
    const filterRankSelectors: RelaxedColumnSelector[] = [...filterRankSignatures.values()].map(
      ({ name, domain }) => ({
        name: exactMatch(name),
        // A bare string in a selector is a regex, and domain values are often JSON, which is
        // not a valid one (enrichment's conditionsOrder, for one). Match them exactly.
        ...(domain && Object.keys(domain).length > 0
          ? {
              domain: Object.fromEntries(
                Object.entries(domain).map(([k, v]) => [k, exactMatch(v)]),
              ),
            }
          : {}),
      }),
    );

    // Sort by ranking-order column (from sampledRows). V3 remaps the ID via originalId.
    const rankingOrderCol = sampledRowsCollection
      .filter({ include: { name: [{ type: "exact", value: "pl7.app/ranking-order" }] } })
      .getColumns()[0];
    const sorting: PTableSorting[] | undefined = rankingOrderCol
      ? [
          {
            column: { type: "column", id: rankingOrderCol.id },
            ascending: true,
            naAndAbsentAreLeastValues: false,
          },
        ]
      : undefined;

    const defaultVisibleSelectors: RelaxedColumnSelector[] = [
      { name: exactMatch("pl7.app/ranking-order") },
      ...filterRankSelectors,
      ...LABEL_KEY_AXIS_SELECTORS,
      ...AA_MAIN_SEQUENCE_SELECTORS,
      ...(kabatEnabled ? [{ name: "^pl7\\.app/vdj/kabatSequence" } as RelaxedColumnSelector] : []),
    ];

    return createPlDataTableV3(ctx, {
      primaryColumns: primaryColumns,
      columns: secondaryColumns,
      tableState: ctx.data.tableState,
      sorting,
      labelsOptions: {
        formatters: {
          // `LinkerParts` replaced the flat label array in SDK 1.81: the chain
          // now arrives as `parts.linkers`, each carrying its rendered `text`.
          linker: (parts, hit) => {
            if (hit?.axesSpec.some((a) => isClusterIdAxisName(a.name))) return undefined;
            const chain = parts.linkers.map((l) => l.text).join(" > ");
            return chain ? `via ${chain}` : undefined;
          },
        },
      },
      displayOptions: {
        ordering: [
          { match: LABEL_KEY_AXIS_SELECTORS, priority: 1000000 },
          { match: AA_MAIN_SEQUENCE_SELECTORS, priority: 999000 },
          ...(filterRankSelectors.length > 0
            ? [{ match: filterRankSelectors, priority: 7000 }]
            : []),
        ],
        visibility: [
          { match: defaultVisibleSelectors, visibility: "default" },
          // Clone-to-cluster mapping is always hidden — it duplicates the
          // clusterId axis label column.
          { match: CLUSTER_ID_SELECTORS, visibility: "hidden" },
          { match: OWN_PLUMBING_SELECTORS, visibility: "hidden" },
          // Catch-all: everything else optional (V3 manages linker columns).
          { match: {}, visibility: "optional" },
        ],
      },
    });
  })

  .output("calculating", (ctx) => {
    if (getInputAnchorRef(ctx.data) === undefined) return false;

    if (!ctx.outputs) return false;

    const outputsState = ctx.outputs.getIsReadyOrError();
    if (outputsState === false) return true;

    return false;
  })

  // Use UMAP output from ctx from clonotype-space block
  .outputWithStatus("umapPf", (ctx) => {
    const umap = umapPoolColumns(ctx);
    if (umap === undefined) return undefined;
    if (umap.some((c) => c.data === undefined)) return undefined;

    // The UMAP columns go on X and Y, so the pFrame is anchored on them: it holds
    // exactly what joins them, plus the columns themselves. createPFrame drops the
    // repeat when discovery already returned an anchor.
    return ctx.createPFrame([...umapRelatedIds(umap), ...umap.map((c) => c.id)]);
  })

  .outputWithStatus("umapPcols", (ctx) => {
    const umap = umapPoolColumns(ctx);
    if (umap === undefined) return undefined;

    return [...umap, ...(sampledRowsGraphColumns(ctx) ?? [])].map(
      (c) =>
        ({
          columnId: c.id,
          spec: c.spec,
        }) satisfies PColumnIdAndSpec,
    );
  })

  .output("clusterColumnOptions", (ctx) => {
    const anchor = getInputAnchorRef(ctx.data);
    if (anchor === undefined) return undefined;

    const anchorSpec = getSpecByRef(anchor);
    if (anchorSpec === undefined) return undefined;

    // A centroid dataset's key axis carries the producing clustering block's id; that run's
    // cluster axis carries the same id. When they match, it's the origin cluster (one centroid
    // per cluster -> diversification is a no-op), so we drop it below. A fresh clustering run on
    // the centroid dataset has a different id and is kept.
    // axesSpec[1] is the clonotype-key axis by platform convention (axis 0 = sampleId), same as the
    // linker matching below. If it's ever absent this resolves to undefined and the origin cluster
    // simply isn't hidden (degrades to prior behaviour, no error).
    const datasetClusteringId =
      anchorSpec.axesSpec[1]?.domain?.["pl7.app/peptide/extractionRunId"] ??
      anchorSpec.axesSpec[1]?.domain?.["pl7.app/repertoire/extractionRunId"];

    // Get linker columns using the same iteration order as util.ts.
    // `getOptions` preserves the `PlRef` wire shape the UI + workflow consume
    // (diversificationColumn is a PlRef), so it stays the entry point here.
    // `isDefault`: may be the automatic diversification default (see defaultClusteringSubset).
    // `forInput`: the input these options were computed for (see inputKeyOf).
    const options: Array<{
      label: string;
      ref: PlRef;
      isDefault: boolean;
      forInput: string | undefined;
    }> = [];
    const inputFilter = getInputFilterRef(ctx.data);
    const subsetId = inputFilter && anchorInitializedId(inputFilter);
    const optionSubsets: (string | undefined)[] = [];

    for (const idx of [0, 1]) {
      let axesToMatch;
      if (idx === 0) {
        axesToMatch = [{}, anchorSpec.axesSpec[1]];
      } else {
        axesToMatch = [anchorSpec.axesSpec[1], {}];
      }

      // Deliberately still on `ctx.resultPool.getOptions`: the picked option is
      // persisted as `data.diversificationColumn` and handed to the workflow's
      // `addAnchor("selectedCluster", ...)`, which needs the `PlRef` wire shape.
      // `deriveColumnOptions` yields `ColumnUniversalId`s instead, so moving to
      // it means changing the workflow and migrating stored data together.
      const linkers = ctx.resultPool.getOptions([
        {
          axes: axesToMatch,
          annotations: { [Annotation.IsLinkerColumn]: "true" },
        },
      ]);

      for (const link of linkers) {
        const linkerSpec = getSpecByRef(link.ref);
        if (!linkerSpec) {
          continue;
        }
        const clusterAxis = linkerSpec.axesSpec.find((axis) => isClusterIdAxisName(axis.name));
        if (!clusterAxis) {
          continue;
        }
        // Hide the origin cluster of a centroid dataset (see datasetClusteringId above).
        if (
          datasetClusteringId !== undefined &&
          clusterAxis.domain?.["pl7.app/clustering/blockId"] === datasetClusteringId
        ) {
          continue;
        }
        // Name the option after the clustering block that produced the linker, which is
        // the last step of its trace
        const trace = readAnnotationJson(linkerSpec, Annotation.Trace);
        let label = (Array.isArray(trace) ? trace.at(-1)?.label : undefined) || "Cluster";
        // A clustering run on a subset says which: two clusterings with the same settings
        // otherwise read the same.
        const clusterSubset = inputSubsetOf(clusterAxis.domain);
        if (clusterSubset !== undefined) {
          const subsetRef = parseJsonSafely<unknown>(clusterSubset);
          const subsetLabel = isPlRef(subsetRef)
            ? getSpecByRef(subsetRef)?.annotations?.[Annotation.Label]
            : undefined;
          if (subsetLabel) label = `${label} / ${subsetLabel}`;
        }
        options.push({
          label,
          ref: link.ref,
          isDefault: false,
          forInput: inputKeyOf(anchor, inputFilter),
        });
        optionSubsets.push(clusterSubset);
      }
    }

    // Mark the automatic diversification default. `undefined` stands for full data here: a
    // full-data run defaults to full-data clusterings; a subset run to its own subset's, or to
    // the full-data ones when it has none.
    const defaultSubset = defaultClusteringSubset(optionSubsets, subsetId);
    options.forEach((o, i) => (o.isDefault = optionSubsets[i] === defaultSubset));

    return options.length > 0 ? options : undefined;
  })

  .output("kabatWarning", (ctx) => {
    if (!ctx.data.kabatNumbering) return undefined;
    const numbered = parseInt(
      ctx.outputs
        ?.resolve({
          field: "kabatStatsContent",
          assertFieldType: "Input",
          allowPermanentAbsence: true,
        })
        ?.getDataAsString() ?? "",
      10,
    );
    if (Number.isNaN(numbered)) return undefined;
    if (numbered === 0) {
      return "Kabat numbering could not be applied to any clonotype. The framework regions may be too divergent from known germline sequences. Kabat sequence columns will be empty.";
    }
    return `Kabat numbering was applied to ${numbered.toLocaleString()} clonotype${numbered === 1 ? "" : "s"}. Clonotypes that could not be numbered will have empty Kabat sequence columns.`;
  })

  .output("isRunning", (ctx) => ctx.outputs?.getIsReadyOrError() === false)

  .title(() => "Lead Selection")

  .subtitle((ctx) => ctx.data.customBlockLabel || defaultSubtitle(ctx.data))

  .sections((ctx) => {
    const ref = getInputAnchorRef(ctx.data);
    const anchorSpec = getSpecByRef(ref);
    // The page is named after what a row is. Receptor datasets, imported or assembled, are
    // clonotypes.
    const source = anchorSpec !== undefined ? recordSource(anchorSpec) : "unknown";
    const spaceLabel =
      source === "amplicon"
        ? "Variant Space"
        : source === "peptide"
          ? "Peptide Space"
          : "Clonotype Space";

    const sections: Array<{ type: "link"; href: `/${string}`; label: string }> = [
      { type: "link", href: "/", label: strings.titles.main },
      // Only offered once an upstream clonotype-space block has produced UMAP columns.
      ...(umapPoolColumns(ctx) !== undefined
        ? [{ type: "link" as const, href: "/umap" as const, label: spaceLabel }]
        : []),
      { type: "link", href: "/selection", label: "Selection Plot" },
    ];
    // Gated on the columns, not on what produced them: an imported set has no V gene to bin by
    // and nothing to count.
    if (anchorSpec !== undefined && hasGeneCalls(anchorSpec)) {
      sections.push(
        { type: "link", href: "/spectratype", label: "CDR3 V Spectratype" },
        { type: "link", href: "/usage", label: "V/J Gene Usage" },
      );
    }
    return sections;
  })

  .done();
