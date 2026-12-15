import { kind } from "@platforma-open/milaboratories.top-antibodies.kind";
import {
  createDatasetSelection,
  createGlobalPObjectId,
  createPrimaryRef,
  type PlRef,
} from "@platforma-sdk/model";
import { describe, expect, test } from "vitest";
import { blockDataModel } from "./dataModel";
import { applyParams, templateParams } from "./params";
import type { BlockData, BlockParams, ScopedColumnId } from "./types";
import { anchorInitializedId } from "./util";

const upstream = "f9212394-932e-49ff-8366-017b840d47e9";
const clustering = "0c1d8d0e-7a6b-4b1a-9a52-3f1f1b6f2e11";
const anchorRef: PlRef = { __isRef: true, blockId: upstream, name: "pf.chain_0/abundance_0" };
const filterRef: PlRef = { __isRef: true, blockId: upstream, name: "pf.sampled" };
const linkerRef: PlRef = { __isRef: true, blockId: clustering, name: "pf.cluster_linker" };

const column = (name: string): ScopedColumnId => ({
  anchorRef,
  column: createGlobalPObjectId(upstream, name),
});
const abundance = column("pl7.app/vdj/readCount");
const cdr3Length = column("pl7.app/vdj/sequenceLength");
const chainCount = column("pl7.app/vdj/chainCount");

const defaults = (): BlockData => blockDataModel.getDefaultData().data;

/** Params as the block receives them: they cross a JSON boundary, which drops undefined keys. */
const viaJson = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** A block set up and looked at: every param set, plus the state params never carry. */
function filled(): BlockData {
  const slot = { anchor: anchorInitializedId(anchorRef)!, preset: "in-vitro" as const };
  return {
    ...defaults(),
    customBlockLabel: "Top binders",
    subtitleLabel: "Run 1 / IGH",
    input: createDatasetSelection(createPrimaryRef(anchorRef, filterRef)),
    preset: "in-vitro",
    topClonotypes: 250,
    kabatNumbering: true,
    rankingMode: "balanced",
    rankingOrder: [
      { id: "r1", isExpanded: true, value: abundance, rankingOrder: "decreasing", weight: 3 },
      { id: "r2", isExpanded: false, value: cdr3Length, rankingOrder: "increasing", weight: 1 },
      { id: "r3", rankingOrder: "decreasing", weight: 1 },
    ],
    filters: [
      {
        id: "f1",
        isExpanded: false,
        value: chainCount,
        filter: { type: "number_greaterThanOrEqualTo", reference: 2 },
      },
      { id: "f2", isExpanded: true, value: cdr3Length },
    ],
    diversificationColumn: linkerRef,
    filtersInitializedForAnchor: slot,
    rankingsInitializedForAnchor: slot,
    graphStateUMAP: { ...defaults().graphStateUMAP, currentTab: "settings" },
    alignmentModel: { colorScheme: { type: "no-color" }, widgets: ["consensus"] },
    inVivoScoreRemovedNotice: true,
  };
}

/** Another block: different columns, the same column picked twice, its own view state. */
function other(): BlockData {
  return {
    ...defaults(),
    customBlockLabel: "Other",
    topClonotypes: 10,
    rankingOrder: [
      { id: "o1", isExpanded: true, value: chainCount, rankingOrder: "increasing", weight: 2 },
      { id: "o2", value: chainCount, rankingOrder: "decreasing", weight: 1 },
    ],
    filters: [{ id: "o3", value: abundance }],
    selectionPlotState: { ...defaults().selectionPlotState, title: "Mine" },
  };
}

/** Params that change the setup: reorder the ranking, drop one, add a filter, unset the rest. */
function reconfigured(): BlockParams {
  return viaJson({
    input: createDatasetSelection(createPrimaryRef(anchorRef)),
    preset: "in-vivo",
    rankingOrder: [
      { value: cdr3Length, rankingOrder: "decreasing" },
      { value: abundance, rankingOrder: "decreasing", weight: 2 },
    ],
    filters: [{ value: abundance, filter: { type: "number_lessThan", reference: 5 } }],
  });
}

const datas: Record<string, () => BlockData> = { defaults, filled, other };
const paramSets: Record<string, () => BlockParams> = {
  empty: () => ({}),
  "template of the filled block": () => viaJson(templateParams(filled())),
  "template of the other block": () => viaJson(templateParams(other())),
  reconfigured,
};

describe("applyParams(d, templateParams(d)) is d", () => {
  for (const [name, data] of Object.entries(datas)) {
    test(name, () => {
      const d = data();
      expect(applyParams(d, viaJson(templateParams(d)))).toEqual(d);
    });
  }
});

describe("templateParams(applyParams(d, p)) does not depend on d", () => {
  for (const [paramsName, params] of Object.entries(paramSets)) {
    for (const [dataName, data] of Object.entries(datas)) {
      test(`${paramsName} onto ${dataName}`, () => {
        const p = params();
        expect(templateParams(applyParams(data(), p))).toEqual(
          templateParams(applyParams(defaults(), p)),
        );
      });
    }
  }
});

describe("applyParams", () => {
  test("the params the tests use are what the kind accepts", () => {
    for (const params of Object.values(paramSets)) {
      expect(() => kind.parseInitializationParams(params())).not.toThrow();
    }
  });

  test("onto the defaults, gives what init(params) gave before", () => {
    // `init` used to take the params itself: every field from params, the ranking rows given
    // their default weight, the rest at its defaults.
    const params = viaJson(templateParams(filled()));
    const { rankingOrder, filters } = filled();
    expect(applyParams(defaults(), params)).toEqual({
      ...defaults(),
      customBlockLabel: "Top binders",
      input: filled().input,
      preset: "in-vitro",
      topClonotypes: 250,
      kabatNumbering: true,
      rankingMode: "balanced",
      rankingOrder: rankingOrder.map(({ value, rankingOrder, weight }) => ({
        value,
        rankingOrder,
        weight,
      })),
      filters: filters.map(({ value, filter }) => ({ value, filter })),
      diversificationColumn: linkerRef,
      filtersInitializedForAnchor: filled().filtersInitializedForAnchor,
      rankingsInitializedForAnchor: filled().rankingsInitializedForAnchor,
    });
  });

  test("gives template rows without a weight the default one", () => {
    const params = viaJson<BlockParams>({
      rankingOrder: [{ value: abundance, rankingOrder: "decreasing" }],
    });
    expect(applyParams(defaults(), params).rankingOrder).toEqual([
      { value: abundance, rankingOrder: "decreasing", weight: 1 },
    ]);
  });

  test("keeps what the params do not describe", () => {
    const block = filled();
    const result = applyParams(block, reconfigured());
    expect(result).toMatchObject({
      subtitleLabel: block.subtitleLabel,
      tableState: block.tableState,
      graphStateUMAP: block.graphStateUMAP,
      cdr3StackedBarPlotState: block.cdr3StackedBarPlotState,
      vjUsagePlotState: block.vjUsagePlotState,
      selectionPlotState: block.selectionPlotState,
      alignmentModel: block.alignmentModel,
      inVivoScoreRemovedNotice: true,
    });
  });

  test("resets what the params describe and leave out", () => {
    const result = applyParams(filled(), reconfigured());
    expect(result).toMatchObject({
      customBlockLabel: "",
      topClonotypes: 100,
      rankingMode: "priority",
    });
    expect(result.kabatNumbering).toBeUndefined();
    expect(result.diversificationColumn).toBeUndefined();
    expect(result.filtersInitializedForAnchor).toBeUndefined();
    expect(result.rankingsInitializedForAnchor).toBeUndefined();
  });

  test("rows follow the params and keep the card state of the row on the same column", () => {
    const result = applyParams(filled(), reconfigured());
    expect(result.rankingOrder).toEqual([
      { id: "r2", isExpanded: false, value: cdr3Length, rankingOrder: "decreasing", weight: 1 },
      { id: "r1", isExpanded: true, value: abundance, rankingOrder: "decreasing", weight: 2 },
    ]);
    // No stored filter is on this column, so the row comes without card state.
    expect(result.filters).toEqual([
      { value: abundance, filter: { type: "number_lessThan", reference: 5 } },
    ]);
  });

  test("a column picked twice pairs its rows in order, each stored row once", () => {
    const params = viaJson<BlockParams>({
      rankingOrder: [
        { value: chainCount, rankingOrder: "decreasing" },
        { value: chainCount, rankingOrder: "decreasing" },
        { value: chainCount, rankingOrder: "decreasing" },
      ],
    });
    expect(applyParams(other(), params).rankingOrder.map((r) => r.id)).toEqual([
      "o1",
      "o2",
      undefined,
    ]);
  });
});
