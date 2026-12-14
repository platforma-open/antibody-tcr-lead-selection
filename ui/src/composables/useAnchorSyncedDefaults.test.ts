import {
  anchorInitializedId,
  applyParams,
  blockDataModel,
  inputKeyOf,
  type BlockData,
  type BlockParams,
  type InitializedForAnchor,
  type ScopedColumnId,
  type WorkflowPreset,
} from "@platforma-open/milaboratories.top-antibodies.model";
import {
  createDatasetSelection,
  createGlobalPObjectId,
  createPrimaryRef,
  type PlRef,
} from "@platforma-sdk/model";
import { afterEach, describe, expect, test } from "vitest";
import { effectScope, nextTick, reactive, type EffectScope } from "vue";
import { pickInput } from "../util";
import { useAnchorSyncedDefaults, type ConfigWithOptions } from "./useAnchorSyncedDefaults";

const runA = "f9212394-932e-49ff-8366-017b840d47e9";
const runB = "5b0e2c41-6d1f-4a57-9d3e-2b8f7c9a1e04";
const anchorA: PlRef = { __isRef: true, blockId: runA, name: "pf.chain_0/abundance_0" };
const anchorB: PlRef = { __isRef: true, blockId: runB, name: "pf.chain_0/abundance_0" };
const filterB: PlRef = { __isRef: true, blockId: runB, name: "pf.sampled" };
const linkerB: PlRef = { __isRef: true, blockId: runB, name: "pf.cluster_linker" };

const column = (anchorRef: PlRef, name: string): ScopedColumnId => ({
  anchorRef,
  column: createGlobalPObjectId(anchorRef.blockId, name),
});
const readCountA = column(anchorA, "pl7.app/vdj/readCount");
const readCountB = column(anchorB, "pl7.app/vdj/readCount");
const lengthB = column(anchorB, "pl7.app/vdj/sequenceLength");
const chainsB = column(anchorB, "pl7.app/vdj/chainCount");

function slot(anchor: PlRef, preset: InitializedForAnchor["preset"]): InitializedForAnchor {
  const id = anchorInitializedId(anchor);
  if (id === undefined) throw new Error("anchor has no id");
  return { anchor: id, preset };
}

/** The filter and ranking configs as the model computes them for an input: one default each. */
function configsFor(anchor: PlRef, filter: PlRef | undefined, defaultColumn: ScopedColumnId) {
  const config: ConfigWithOptions = {
    options: [{ value: defaultColumn, label: "Read count" }],
    defaults: [defaultColumn],
    inputKey: inputKeyOf(anchor, filter),
  };
  return { rankingConfig: config, filterConfig: config };
}

type Outputs = { rankingConfig?: ConfigWithOptions; filterConfig?: ConfigWithOptions };

/**
 * The filter and ranking lists of the settings panel, wired to the composable much as
 * FilterList.vue and RankList.vue wire them; defaults apply for the in-vivo preset only.
 */
function mountLists(data: BlockData, outputs: Outputs): EffectScope {
  const scope = effectScope();
  scope.run(() => {
    const defaultsOf = (config: ConfigWithOptions | undefined) =>
      data.preset === "in-vivo" ? (config?.options?.map((o) => o.value) ?? []) : [];
    const common = {
      getAnchor: () => data.input?.primary.column,
      getFilter: () => data.input?.primary.filter,
      getPreset: () => data.preset,
      hasExistingStateForConfig: () => false,
    };
    useAnchorSyncedDefaults({
      ...common,
      getConfig: () => outputs.rankingConfig,
      clearState: () => (data.rankingOrder = []),
      applyDefaults: () =>
        (data.rankingOrder = defaultsOf(outputs.rankingConfig).map((value) => ({
          value,
          rankingOrder: "decreasing",
          weight: 1,
        }))),
      hasDefaults: () => defaultsOf(outputs.rankingConfig).length > 0,
      hasAnyItems: () => data.rankingOrder.length > 0,
      getInitializedAnchorKey: () => {
        const stored = data.rankingsInitializedForAnchor;
        return stored?.preset === (data.preset ?? "none") ? stored.anchor : undefined;
      },
      setInitializedAnchorKey: (key) =>
        (data.rankingsInitializedForAnchor =
          key === undefined ? undefined : { anchor: key, preset: data.preset ?? "none" }),
    });
    useAnchorSyncedDefaults({
      ...common,
      getConfig: () => outputs.filterConfig,
      clearState: () => (data.filters = []),
      applyDefaults: () =>
        (data.filters = defaultsOf(outputs.filterConfig).map((value) => ({ value }))),
      hasDefaults: () => defaultsOf(outputs.filterConfig).length > 0,
      hasAnyItems: () => data.filters.length > 0,
      getInitializedAnchorKey: () => {
        const stored = data.filtersInitializedForAnchor;
        return stored?.preset === (data.preset ?? "none") ? stored.anchor : undefined;
      },
      setInitializedAnchorKey: (key) =>
        (data.filtersInitializedForAnchor =
          key === undefined ? undefined : { anchor: key, preset: data.preset ?? "none" }),
    });
  });
  return scope;
}

/** A block set up on dataset A with one filter and one ranking row, its settings panel open. */
function openBlockOnA(preset: WorkflowPreset | undefined) {
  const data = reactive<BlockData>({
    ...blockDataModel.getDefaultData().data,
    input: createDatasetSelection(createPrimaryRef(anchorA)),
    preset,
    rankingOrder: [{ value: readCountA, rankingOrder: "decreasing", weight: 1 }],
    filters: [{ value: readCountA }],
    rankingsInitializedForAnchor: slot(anchorA, preset ?? "none"),
    filtersInitializedForAnchor: slot(anchorA, preset ?? "none"),
  });
  const outputs = reactive<Outputs>(configsFor(anchorA, undefined, readCountA));
  scope = mountLists(data, outputs);
  return { data, outputs };
}

/** The settings params carry, as plain JSON: absent and undefined read the same. */
const settings = (d: BlockData): unknown =>
  JSON.parse(
    JSON.stringify({
      input: d.input,
      preset: d.preset,
      diversificationColumn: d.diversificationColumn,
      rankingOrder: d.rankingOrder,
      filters: d.filters,
      rankingsInitializedForAnchor: d.rankingsInitializedForAnchor,
      filtersInitializedForAnchor: d.filtersInitializedForAnchor,
    }),
  );

let scope: EffectScope | undefined;
afterEach(() => scope?.stop());

describe("lists open on another input", () => {
  test("params that bring a new dataset keep the settings they bring", async () => {
    const { data, outputs } = openBlockOnA("in-vivo");
    await nextTick();

    const params: BlockParams = {
      input: createDatasetSelection(createPrimaryRef(anchorB, filterB)),
      preset: "in-vitro",
      diversificationColumn: linkerB,
      rankingOrder: [
        { value: lengthB, rankingOrder: "increasing", weight: 2 },
        { value: chainsB, rankingOrder: "decreasing", weight: 1 },
      ],
      filters: [{ value: chainsB, filter: { type: "number_greaterThanOrEqualTo", reference: 2 } }],
      rankingsInitializedForAnchor: slot(anchorB, "in-vitro"),
      filtersInitializedForAnchor: slot(anchorB, "in-vitro"),
    };
    const next = applyParams(data, params);
    const expected = settings(next);
    Object.assign(data, next);

    // The configs still describe dataset A, then catch up with B.
    await nextTick();
    expect(settings(data)).toEqual(expected);
    Object.assign(outputs, configsFor(anchorB, filterB, readCountB));
    await nextTick();
    expect(settings(data)).toEqual(expected);
  });

  test("a dataset the user picks still takes its own defaults", async () => {
    const { data, outputs } = openBlockOnA("in-vivo");
    await nextTick();

    pickInput(data, createDatasetSelection(createPrimaryRef(anchorB)));
    expect(data.preset).toBeUndefined();
    await nextTick();
    // Cleared at once: the lists were chosen for dataset A.
    expect(data.rankingOrder).toEqual([]);
    expect(data.filters).toEqual([]);

    Object.assign(outputs, configsFor(anchorB, undefined, readCountB));
    data.preset = "in-vivo";
    await nextTick();
    expect(data.rankingOrder).toEqual([
      { value: readCountB, rankingOrder: "decreasing", weight: 1 },
    ]);
    expect(data.filters).toEqual([{ value: readCountB }]);
    expect(data.rankingsInitializedForAnchor).toEqual(slot(anchorB, "in-vivo"));
  });

  test("another filter the user picks for the same dataset clears lists made without a preset", async () => {
    const { data } = openBlockOnA(undefined);
    await nextTick();

    pickInput(data, createDatasetSelection(createPrimaryRef(anchorA, filterB)));
    await nextTick();
    expect(data.rankingOrder).toEqual([]);
    expect(data.filters).toEqual([]);
  });
});

describe("pickInput", () => {
  const picked = (): Parameters<typeof pickInput>[0] => ({
    input: createDatasetSelection(createPrimaryRef(anchorB)),
    preset: "in-vivo",
    diversificationColumn: linkerB,
    rankingsInitializedForAnchor: slot(anchorB, "in-vivo"),
    filtersInitializedForAnchor: slot(anchorB, "in-vivo"),
  });

  test("another filter of the same dataset clears the settings chosen for the previous input", () => {
    const data = picked();
    pickInput(data, createDatasetSelection(createPrimaryRef(anchorB, filterB)));
    expect(data).toEqual({
      input: createDatasetSelection(createPrimaryRef(anchorB, filterB)),
      preset: undefined,
      diversificationColumn: undefined,
      rankingsInitializedForAnchor: undefined,
      filtersInitializedForAnchor: undefined,
    });
  });

  test("the same input again changes nothing else", () => {
    const data = picked();
    pickInput(data, createDatasetSelection(createPrimaryRef(anchorB)));
    expect(data).toEqual(picked());
  });
});
