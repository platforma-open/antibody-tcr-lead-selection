import type { AxisSpec, ColumnRecipe, PColumnSpec, PObjectId } from "@platforma-sdk/model";
import {
  canonicalizeAxisId,
  createColumnDiscoveredId,
  createGlobalPObjectId,
  DataColumn,
} from "@platforma-sdk/model";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  dedupByLeafId,
  defaultsForSubset,
  defaultClusteringSubset,
  isOnAnchorAxes,
  findRecordAxis,
  isFromAnotherDataset,
  isKeyedByAnchorRecords,
  isPresenceOnlyColumn,
  isRankableMatch,
  rankingLevelOf,
  normalizeWeights,
  readInitializedForAnchor,
  withoutPerSampleLinked,
  withRankingWeights,
} from "./util";

const sampleAxis: AxisSpec = { type: "String", name: "pl7.app/sampleId" };
const clonotypeAxis: AxisSpec = {
  type: "String",
  name: "pl7.app/vdj/clonotypeKey",
  domain: { "pl7.app/vdj/clonotypingRunId": "run1" },
};
/** Same name and type as the anchor's clonotype axis, with one more domain key. */
const narrowerClonotypeAxis: AxisSpec = {
  type: "String",
  name: "pl7.app/vdj/clonotypeKey",
  domain: { "pl7.app/vdj/clonotypingRunId": "run1", "pl7.app/vdj/chain": "IGH" },
};
/** Same name and type as the anchor's clonotype axis, carrying no domain at all. */
const undomainedClonotypeAxis: AxisSpec = {
  type: "String",
  name: "pl7.app/vdj/clonotypeKey",
};

/** The Contrast axis differential-clonotype-abundance mints; the anchor has no such axis. */
const contrastAxis: AxisSpec = {
  type: "String",
  name: "pl7.app/dea/contrast",
  domain: { "pl7.app/blockId": "da1" },
};

/** The axis a clustering block mints, carried instead of the record axis. */
const clusterAxis: AxisSpec = {
  type: "String",
  name: "pl7.app/vdj/clusterId",
  domain: { "pl7.app/blockId": "clust1" },
};

/** The dataset lead selection anchors on. */
const anchor: PColumnSpec = {
  kind: "PColumn",
  name: "pl7.app/vdj/readCount",
  valueType: "Int",
  axesSpec: [sampleAxis, clonotypeAxis],
  annotations: { "pl7.app/isAnchor": "true" },
};

const col = (over: Partial<PColumnSpec> & { axesSpec: AxisSpec[] }): PColumnSpec => ({
  kind: "PColumn",
  name: "test/column",
  valueType: "Int",
  annotations: {},
  ...over,
});

describe("isPresenceOnlyColumn", () => {
  test("a repertoire-labeling label column is presence-only", () => {
    // github.com/platforma-open/repertoire-labeling PR #1. The block emits one sparse Int
    // column per label. The value is the literal 1. The anchor supplies the entity axis.
    const label = col({
      name: "pl7.app/tag",
      valueType: "Int",
      axesSpec: [clonotypeAxis],
      domain: { "pl7.app/tag/name": "AAAAAAAAAAAAAAAAAAAAAAAA" },
      annotations: { "pl7.app/label": "Strong binders", "pl7.app/isSubset": "true" },
    });
    expect(isPresenceOnlyColumn(label, anchor)).toBe(true);
  });

  test("NON-REGRESSION: differential-clonotype-abundance Log2FC is not presence-only", () => {
    // The column carries the annotation. It also carries a Contrast axis the anchor lacks,
    // so it is not a subset of the dataset. Its values are real. It keeps its numeric
    // operators and stays rankable.
    const log2fc = col({
      name: "pl7.app/dea/log2foldchange",
      valueType: "Double",
      axesSpec: [contrastAxis, clonotypeAxis],
      annotations: { "pl7.app/label": "Log2FC", "pl7.app/isSubset": "true" },
    });
    expect(isPresenceOnlyColumn(log2fc, anchor)).toBe(false);
  });

  // Axis identity includes domain. A same-named axis with an extra key is a different
  // axis. It keys different entities.
  test("an axis with an extra domain key is not presence-only", () => {
    const narrower = col({
      axesSpec: [narrowerClonotypeAxis],
      annotations: { "pl7.app/isSubset": "true" },
    });
    expect(isPresenceOnlyColumn(narrower, anchor)).toBe(false);
  });

  // The same rule in the other direction. A label column whose axis lost the anchor's
  // domain keeps its full operator list.
  test("an axis carrying no domain is not presence-only against a domained anchor", () => {
    const undomained = col({
      axesSpec: [undomainedClonotypeAxis],
      annotations: { "pl7.app/isSubset": "true" },
    });
    expect(isPresenceOnlyColumn(undomained, anchor)).toBe(false);
  });

  test("a subset-shaped column without the annotation is not presence-only", () => {
    const score = col({
      valueType: "Double",
      axesSpec: [clonotypeAxis],
      annotations: { "pl7.app/isScore": "true" },
    });
    expect(isPresenceOnlyColumn(score, anchor)).toBe(false);
  });

  test("a column keyed by the full anchor axis set is presence-only", () => {
    const perSample = col({
      axesSpec: [sampleAxis, clonotypeAxis],
      annotations: { "pl7.app/isSubset": "true" },
    });
    expect(isPresenceOnlyColumn(perSample, anchor)).toBe(true);
  });
});

describe("isPresenceOnlyColumn invariants", () => {
  // Five axes, arrays of one to three: 155 combinations, so these enumerate the space
  // rather than sample it. The pool holds two axes that collide with the anchor's
  // clonotype axis on name and differ only in domain.
  const pool: AxisSpec[] = [
    sampleAxis,
    clonotypeAxis,
    contrastAxis,
    narrowerClonotypeAxis,
    undomainedClonotypeAxis,
  ];
  const axisCombinations: AxisSpec[][] = [];
  for (const a of pool) {
    axisCombinations.push([a]);
    for (const b of pool) {
      axisCombinations.push([a, b]);
      for (const c of pool) axisCombinations.push([a, b, c]);
    }
  }

  const anchorAxisIds = new Set(anchor.axesSpec.map(canonicalizeAxisId));
  const annotated = (axesSpec: AxisSpec[]) =>
    col({ axesSpec, annotations: { "pl7.app/isSubset": "true" } });

  test("an unannotated column is never presence-only", () => {
    for (const axesSpec of axisCombinations) {
      expect(isPresenceOnlyColumn(col({ axesSpec, annotations: {} }), anchor)).toBe(false);
    }
  });

  // Both directions, so a constant-false implementation fails this test.
  test("the verdict tracks whether every axis id is one the anchor carries", () => {
    for (const axesSpec of axisCombinations) {
      const allFromAnchor = axesSpec.every((a) => anchorAxisIds.has(canonicalizeAxisId(a)));
      expect(isPresenceOnlyColumn(annotated(axesSpec), anchor)).toBe(allFromAnchor);
    }
  });

  test("the combinations reach both verdicts", () => {
    const verdicts = axisCombinations.map((a) => isPresenceOnlyColumn(annotated(a), anchor));
    expect(verdicts).toContain(true);
    expect(verdicts).toContain(false);
  });
});

describe("isRankableMatch", () => {
  // Real ids. `isRankableMatch` passes them to `extractPObjectId`.
  const idOf = (name: string) => createGlobalPObjectId("block1", name);
  const recipe = (name: string, spec: PColumnSpec) =>
    ({ id: idOf(name), getSpec: () => spec }) as unknown as ColumnRecipe;

  const presenceOnly = col({
    axesSpec: [clonotypeAxis],
    annotations: { "pl7.app/isSubset": "true" },
  });
  const score = col({
    valueType: "Double",
    axesSpec: [clonotypeAxis],
    annotations: { "pl7.app/isScore": "true" },
  });

  test("an ordinary score column is rankable", () => {
    expect(isRankableMatch(recipe("s", score), anchor, new Set())).toBe(true);
  });

  test("a presence-only column is not rankable", () => {
    expect(isRankableMatch(recipe("p", presenceOnly), anchor, new Set())).toBe(false);
  });

  // The guard for saved projects. Without it, preset defaults replace a ranking list of
  // only presence-only columns. That changes which clonotypes the block selects.
  test("a presence-only column the saved ranking names stays rankable", () => {
    expect(isRankableMatch(recipe("p", presenceOnly), anchor, new Set([idOf("p")]))).toBe(true);
  });

  test("a lead-selection-produced column is never rankable, saved or not", () => {
    const produced = col({
      valueType: "Double",
      axesSpec: [clonotypeAxis],
      annotations: {
        "pl7.app/trace": JSON.stringify([
          { type: "milaboratories.antibody-tcr-lead-selection", label: "Lead Selection" },
        ]),
      },
    });
    expect(isRankableMatch(recipe("l", produced), anchor, new Set())).toBe(false);
    expect(isRankableMatch(recipe("l", produced), anchor, new Set([idOf("l")]))).toBe(false);
  });
});

describe("readInitializedForAnchor", () => {
  const blockId = "f9212394-932e-49ff-8366-017b840d47e9";
  const name = "pf.chain_0/abundance_0";
  const canonical = createGlobalPObjectId(blockId, name);

  test("splits the old joined string, dropping extra ref fields", () => {
    const stored = `${JSON.stringify({ __isRef: true, blockId, name, requireEnrichments: true })}::none`;
    expect(readInitializedForAnchor(stored)).toEqual({ anchor: canonical, preset: "none" });
  });

  test("takes the preset from after the last separator", () => {
    const stored = `${JSON.stringify({ __isRef: true, blockId, name: "a::b" })}::in-vivo`;
    expect(readInitializedForAnchor(stored)).toEqual({
      anchor: createGlobalPObjectId(blockId, "a::b"),
      preset: "in-vivo",
    });
  });

  test("reads a string with no separator as preset none", () => {
    const stored = JSON.stringify({ __isRef: true, blockId, name });
    expect(readInitializedForAnchor(stored)).toEqual({ anchor: canonical, preset: "none" });
  });

  test("keeps an already-split slot", () => {
    const slot = { anchor: canonical, preset: "in-vitro" };
    expect(readInitializedForAnchor(slot)).toEqual(slot);
  });

  test("re-mints an already-split anchor in canonical key order", () => {
    const slot = { anchor: JSON.stringify({ name, blockId, __isRef: true }), preset: "none" };
    expect(readInitializedForAnchor(slot)).toEqual({ anchor: canonical, preset: "none" });
  });

  test("drops a slot whose anchor is not a reference", () => {
    expect(readInitializedForAnchor("not json::none")).toBeUndefined();
    expect(readInitializedForAnchor({ anchor: "{}", preset: "none" })).toBeUndefined();
    expect(readInitializedForAnchor({ anchor: canonical })).toBeUndefined();
    expect(readInitializedForAnchor(42)).toBeUndefined();
    expect(readInitializedForAnchor(undefined)).toBeUndefined();
  });
});

describe("defaultsForSubset", () => {
  const F = createGlobalPObjectId("labeling", "labels.F");
  const G = createGlobalPObjectId("labeling", "labels.G");
  let n = 0;
  const scoreCol = (name: string, subset?: string, subsetKey = "pl7.app/inputSubset") => {
    const domain: Record<string, string> = { "pl7.app/vdj/chain": "IGHeavy" };
    if (subset !== undefined) domain[subsetKey] = subset;
    const spec = col({ name, valueType: "Double", domain, axesSpec: [clonotypeAxis] });
    return { id: `c${n++}`, getSpec: () => spec } as unknown as ColumnRecipe;
  };
  const ids = (cols: ColumnRecipe[]) => cols.map((c) => c.id);

  const REPERTOIRE = "pl7.app/vdj/repertoireScore";
  const LIABILITY = "pl7.app/vdj/developabilityScore";

  test("full-data run: only full-data columns", () => {
    const full = scoreCol(LIABILITY);
    const onF = scoreCol(LIABILITY, F);
    expect(ids(defaultsForSubset([full, onF], undefined))).toEqual([full.id]);
  });

  test("subset run: its own subset's column wins over the full-data one", () => {
    const full = scoreCol(LIABILITY);
    const onF = scoreCol(LIABILITY, F);
    expect(ids(defaultsForSubset([full, onF], F))).toEqual([onF.id]);
  });

  test("subset run: a per-sequence column falls back to full data", () => {
    const full = scoreCol(LIABILITY);
    expect(ids(defaultsForSubset([full], F))).toEqual([full.id]);
  });

  test("subset run: the repertoire score also falls back to full data", () => {
    const full = scoreCol(REPERTOIRE);
    const onF = scoreCol(REPERTOIRE, F);
    expect(ids(defaultsForSubset([full], F))).toEqual([full.id]);
    expect(ids(defaultsForSubset([full, onF], F))).toEqual([onF.id]);
    expect(ids(defaultsForSubset([full, onF], undefined))).toEqual([full.id]);
  });

  test("the legacy pl7.app/subset stamp counts as the same subset", () => {
    const full = scoreCol(LIABILITY);
    const onF = scoreCol(LIABILITY, F, "pl7.app/subset");
    expect(ids(defaultsForSubset([full, onF], F))).toEqual([onF.id]);
    expect(ids(defaultsForSubset([full, onF], undefined))).toEqual([full.id]);
  });

  test("a column computed on a different subset is never a default", () => {
    const onG = scoreCol(LIABILITY, G);
    expect(ids(defaultsForSubset([onG], F))).toEqual([]);
    expect(ids(defaultsForSubset([onG], undefined))).toEqual([]);
  });
});

describe("defaultClusteringSubset", () => {
  const F = createGlobalPObjectId("labeling", "labels.F");
  const G = createGlobalPObjectId("labeling", "labels.G");
  test.for<{
    available: (string | undefined)[];
    subset: string | undefined;
    expected: string | undefined;
    why: string;
  }>([
    { available: [undefined, F], subset: undefined, expected: undefined, why: "full-data run" },
    { available: [undefined, F], subset: F, expected: F, why: "subset run, own subset exists" },
    {
      available: [undefined, G],
      subset: F,
      expected: undefined,
      why: "subset run, falls back to full data",
    },
  ])("$why", ({ available, subset, expected }) => {
    expect(defaultClusteringSubset(available, subset)).toBe(expected);
  });
});

describe("rankingLevelOf", () => {
  test("a per-clonotype column is clonotype-level", () => {
    expect(rankingLevelOf(col({ axesSpec: [clonotypeAxis] }), anchor, false)).toBe("clonotype");
  });

  test("a column on the cluster axis alone is cluster-level", () => {
    expect(rankingLevelOf(col({ axesSpec: [clusterAxis] }), anchor, false)).toBe("cluster");
  });

  test("a column carrying the record axis AND another is clonotype-level", () => {
    // Where the workflow's rule and `isOnAnchorAxes` disagree.
    const spec = col({ axesSpec: [clonotypeAxis, contrastAxis] });
    expect(rankingLevelOf(spec, anchor, false)).toBe("clonotype");
    expect(isOnAnchorAxes(spec, anchor)).toBe(false);
  });

  test("the record axis is matched by name, as the workflow matches it", () => {
    // A narrower domain is a different axis to `canonicalizeAxisId`, the same one to the
    // workflow. The label follows the workflow.
    const narrower = col({ axesSpec: [narrowerClonotypeAxis] });
    const undomained = col({ axesSpec: [undomainedClonotypeAxis] });
    expect(rankingLevelOf(narrower, anchor, false)).toBe("clonotype");
    expect(rankingLevelOf(undomained, anchor, false)).toBe("clonotype");
    expect(isOnAnchorAxes(narrower, anchor)).toBe(false);
  });

  test("a column reached through a link between two datasets is linked", () => {
    // Whatever its axes: the other dataset's record axis can share the anchor's name.
    expect(rankingLevelOf(col({ axesSpec: [narrowerClonotypeAxis] }), anchor, true)).toBe("linked");
    expect(rankingLevelOf(col({ axesSpec: [clusterAxis] }), anchor, true)).toBe("linked");
  });

  test("a column on neither the record axis nor a cluster axis is linked", () => {
    expect(rankingLevelOf(col({ axesSpec: [contrastAxis] }), anchor, false)).toBe("linked");
  });

  test("an anchor with no record axis has no levels to tell apart", () => {
    const sampleOnlyAnchor: PColumnSpec = { ...anchor, axesSpec: [sampleAxis] };
    expect(rankingLevelOf(col({ axesSpec: [clusterAxis] }), sampleOnlyAnchor, false)).toBe(
      "clonotype",
    );
  });
});

describe("withoutPerSampleLinked", () => {
  const idOf = (name: string) => createGlobalPObjectId("block1", name);
  const cellAxis: AxisSpec = { type: "String", name: "pl7.app/sc/cellId" };

  /** Linker specs as the pool would resolve them. `unreadable` is deliberately absent. */
  const linkerSpecs = new Map<PObjectId, PColumnSpec>([
    [idOf("clusterLinker"), col({ axesSpec: [clonotypeAxis, clusterAxis] })],
    [idOf("datasetLinker"), col({ axesSpec: [clonotypeAxis, narrowerClonotypeAxis] })],
    [idOf("cellLinker"), col({ axesSpec: [sampleAxis, cellAxis, clonotypeAxis] })],
  ]);

  /** A column as discovery returns it: the leaf, reached through `linkers` in order. */
  const reached = (leaf: string, ...linkers: string[]) => {
    const leafId = idOf(leaf);
    const linkerIds = linkers.map(idOf);
    const query = linkerIds.reduceRight<unknown>(
      (inner, linker) => ({
        type: "linkerJoin",
        linker: { column: linker },
        secondary: [{ entry: inner }],
      }),
      { type: "column", column: leafId },
    );
    return {
      id: linkerIds.length
        ? createColumnDiscoveredId({
            column: leafId,
            path: linkerIds.map((column) => ({ type: "linker" as const, column })),
          })
        : leafId,
      getQuery: () => query,
    } as unknown as ColumnRecipe;
  };

  const kept = (...recipes: ColumnRecipe[]) =>
    withoutPerSampleLinked(recipes, sampleAxis.name).map((c) => c.id);

  beforeEach(() => {
    vi.spyOn(DataColumn, "fromId").mockImplementation(((id: PObjectId) => {
      const spec = linkerSpecs.get(id);
      return spec && { getSpec: () => spec };
    }) as unknown as typeof DataColumn.fromId);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("a column reached without a linker is kept", () => {
    const direct = reached("direct");
    expect(kept(direct)).toEqual([direct.id]);
    expect(DataColumn.fromId).not.toHaveBeenCalled();
  });

  test("a column reached through linkers with no sample axis is kept", () => {
    const linked = reached("linked", "datasetLinker", "clusterLinker");
    expect(kept(linked)).toEqual([linked.id]);
  });

  test.each([
    { where: "first", linkers: ["cellLinker", "clusterLinker"] },
    { where: "last", linkers: ["datasetLinker", "cellLinker"] },
    { where: "only", linkers: ["cellLinker"] },
  ])("a column behind a per-sample linker is dropped ($where on the path)", ({ linkers }) => {
    expect(kept(reached("perCell", ...linkers))).toEqual([]);
  });

  test("a linker whose spec cannot be read counts as per-sample", () => {
    expect(kept(reached("pending", "unreadable"))).toEqual([]);
  });

  test("only the per-sample variant of a column reachable both ways is dropped", () => {
    const perCell = reached("both", "datasetLinker", "cellLinker");
    const safe = reached("both", "clusterLinker");
    expect(kept(perCell, safe)).toEqual([safe.id]);
  });

  // Deduplicating first would keep the per-sample variant and then lose the column.
  test("filtering before the dedup keeps a column whose first variant is per-sample", () => {
    const perCell = reached("both", "datasetLinker", "cellLinker");
    const safe = reached("both", "clusterLinker");
    const filtered = withoutPerSampleLinked([perCell, safe], sampleAxis.name);
    expect(dedupByLeafId(filtered)).toEqual([safe]);
    expect(withoutPerSampleLinked(dedupByLeafId([perCell, safe]), sampleAxis.name)).toEqual([]);
  });
});

describe("normalizeWeights", () => {
  test("a weight normalizes to its part of the total", () => {
    expect(normalizeWeights([3, 1])).toEqual([0.75, 0.25]);
  });

  test("only the proportions count", () => {
    expect(normalizeWeights([2, 2])).toEqual(normalizeWeights([1, 1]));
    expect(normalizeWeights([30, 10])).toEqual(normalizeWeights([3, 1]));
  });

  test("weights that sum to zero read as equal, not as NaN", () => {
    expect(normalizeWeights([0, 0, 0])).toEqual([1 / 3, 1 / 3, 1 / 3]);
  });

  test("no weights, nothing to normalize", () => {
    expect(normalizeWeights([])).toEqual([]);
  });

  test("a descending series normalizes to the brief's numbers", () => {
    const [a, b, c] = normalizeWeights([3, 2, 1]);
    expect([a, b, c].map((s) => Math.round(s * 100) / 100)).toEqual([0.5, 0.33, 0.17]);
  });
});

describe("withRankingWeights", () => {
  const rank = (over: Partial<{ weight: number; id: string }> = {}) => ({
    value: undefined,
    rankingOrder: "decreasing" as const,
    ...over,
  });

  test("a list written before weights existed gets equal weights", () => {
    // Its order is still its priority, and `priority` mode is where it lands; the
    // weights only come into play if the user switches to the balanced score.
    expect(withRankingWeights([rank(), rank(), rank()]).map((r) => r.weight)).toEqual([1, 1, 1]);
  });

  test("one metric takes the whole score", () => {
    expect(withRankingWeights([rank()]).map((r) => r.weight)).toEqual([1]);
  });

  test("weights already set are left alone", () => {
    expect(withRankingWeights([rank({ weight: 0.2 }), rank({ weight: 5 })])).toEqual([
      rank({ weight: 0.2 }),
      rank({ weight: 5 }),
    ]);
  });

  test("a weight of zero is a choice, not a missing value", () => {
    expect(withRankingWeights([rank({ weight: 0 }), rank()]).map((r) => r.weight)).toEqual([0, 1]);
  });

  test("beside weights that are already set, a missing one takes the default", () => {
    // Only a hand-written template produces this.
    expect(withRankingWeights([rank({ weight: 4 }), rank(), rank()]).map((r) => r.weight)).toEqual([
      4, 1, 1,
    ]);
  });

  test("an empty list stays empty", () => {
    expect(withRankingWeights([])).toEqual([]);
  });

  test("a missing list reads as an empty one", () => {
    // Stored data need not hold every declared field, and a throwing migration leaves the block
    // unable to take the new pack at all.
    expect(withRankingWeights(undefined)).toEqual([]);
  });

  test("everything else on the row survives", () => {
    const rows = [rank({ id: "rank-1" })];
    expect(withRankingWeights(rows)[0]).toEqual({ ...rows[0], weight: 1 });
  });
});

describe("dataset boundary of score defaults", () => {
  /** Cluster axis of a clustering over the anchor's records. */
  const ownClusterAxis: AxisSpec = {
    type: "String",
    name: "pl7.app/clusterId",
    domain: { "pl7.app/vdj/clonotypingRunId": "run1", "pl7.app/clustering/blockId": "c1" },
  };
  /** Lineage axis: deliberately carries no clonotype domain, a lineage may span datasets. */
  const lineageAxis: AxisSpec = {
    type: "String",
    name: "pl7.app/clusterId",
    domain: { "pl7.app/clustering/blockId": "lineage1" },
  };
  /** Record axis of a single-cell reference joined by VDJ Integration. */
  const referenceAxis: AxisSpec = {
    type: "String",
    name: "pl7.app/vdj/scClonotypeKey",
    domain: { "pl7.app/vdj/clonotypingRunId": "run2" },
  };
  /** Bulk record axis of another clonotyping run. */
  const otherRunAxis: AxisSpec = {
    ...clonotypeAxis,
    domain: { "pl7.app/vdj/clonotypingRunId": "run2" },
  };
  /** Cluster axis of a clustering over the reference's records. */
  const referenceClusterAxis: AxisSpec = {
    type: "String",
    name: "pl7.app/clusterId",
    domain: { "pl7.app/vdj/clonotypingRunId": "run2", "pl7.app/clustering/blockId": "c2" },
  };

  const linker = (axesSpec: AxisSpec[]) => col({ axesSpec, name: "test/linker" });
  const clusteringLinker = linker([clonotypeAxis, ownClusterAxis]);
  const lineageLinker = linker([clonotypeAxis, lineageAxis]);
  const integrationLinker = linker([clonotypeAxis, referenceAxis]);
  const referenceClusteringLinker = linker([referenceAxis, referenceClusterAxis]);

  describe("isFromAnotherDataset", () => {
    test.each([
      {
        why: "the anchor's own column",
        axesSpec: [sampleAxis, clonotypeAxis],
        path: [],
        expected: false,
      },
      {
        why: "a narrower record axis of the anchor's run",
        axesSpec: [narrowerClonotypeAxis],
        path: [],
        expected: false,
      },
      {
        why: "cluster-level score via the anchor's clustering",
        axesSpec: [ownClusterAxis],
        path: [clusteringLinker],
        expected: false,
      },
      {
        why: "lineage-level score via the anchor's lineages",
        axesSpec: [lineageAxis],
        path: [lineageLinker],
        expected: false,
      },
      {
        why: "column of an unlinked extra axis",
        axesSpec: [sampleAxis, contrastAxis],
        path: [],
        expected: false,
      },
      {
        why: "reference column via VDJ Integration",
        axesSpec: [referenceAxis],
        path: [integrationLinker],
        expected: true,
      },
      {
        why: "reference cluster score, foreign only on the path",
        axesSpec: [referenceClusterAxis],
        path: [integrationLinker, referenceClusteringLinker],
        expected: true,
      },
      { why: "a record axis of another run", axesSpec: [otherRunAxis], path: [], expected: true },
    ])("$why", ({ axesSpec, path, expected }) => {
      expect(isFromAnotherDataset(col({ axesSpec }), path, anchor)).toBe(expected);
    });

    test("the anchor's record axis is found by name, whatever its position", () => {
      const reversedAnchor = { ...anchor, axesSpec: [clonotypeAxis, sampleAxis] };
      expect(findRecordAxis(reversedAnchor)).toBe(clonotypeAxis);
      expect(isFromAnotherDataset(col({ axesSpec: [otherRunAxis] }), [], reversedAnchor)).toBe(
        true,
      );
      expect(
        isFromAnotherDataset(col({ axesSpec: [narrowerClonotypeAxis] }), [], reversedAnchor),
      ).toBe(false);
    });

    test("an anchor without a record axis treats nothing as foreign", () => {
      const sampleOnlyAnchor = { ...anchor, axesSpec: [sampleAxis] };
      expect(findRecordAxis(sampleOnlyAnchor)).toBeUndefined();
      expect(isFromAnotherDataset(col({ axesSpec: [referenceAxis] }), [], sampleOnlyAnchor)).toBe(
        false,
      );
    });

    test("an undomained anchor record axis counts only itself as own", () => {
      const undomainedAnchor = { ...anchor, axesSpec: [sampleAxis, undomainedClonotypeAxis] };
      expect(
        isFromAnotherDataset(col({ axesSpec: [undomainedClonotypeAxis] }), [], undomainedAnchor),
      ).toBe(false);
      expect(isFromAnotherDataset(col({ axesSpec: [referenceAxis] }), [], undomainedAnchor)).toBe(
        true,
      );
    });
  });

  describe("isKeyedByAnchorRecords", () => {
    test.each([
      {
        why: "the anchor's own axes",
        axesSpec: [sampleAxis, clonotypeAxis],
        path: [],
        expected: true,
      },
      {
        why: "cluster axis reached through its linker",
        axesSpec: [ownClusterAxis],
        path: [clusteringLinker],
        expected: true,
      },
      {
        why: "lineage axis reached through its linker",
        axesSpec: [lineageAxis],
        path: [lineageLinker],
        expected: true,
      },
      {
        why: "cluster axis with no linker on the path",
        axesSpec: [ownClusterAxis],
        path: [],
        expected: false,
      },
      {
        why: "an unlinked extra axis",
        axesSpec: [sampleAxis, contrastAxis],
        path: [],
        expected: false,
      },
    ])("$why", ({ axesSpec, path, expected }) => {
      expect(isKeyedByAnchorRecords(col({ axesSpec }), path, anchor)).toBe(expected);
    });
  });
});
