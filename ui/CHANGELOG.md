# @platforma-open/milaboratories.top-antibodies.ui

## 5.4.5

### Patch Changes

- Updated dependencies [b488f76]
  - @platforma-open/milaboratories.top-antibodies.model@5.6.2

## 5.4.4

### Patch Changes

- Updated dependencies [a68a150]
  - @platforma-open/milaboratories.top-antibodies.model@5.6.1

## 5.4.3

### Patch Changes

- Updated dependencies [016598c]
  - @platforma-open/milaboratories.top-antibodies.model@5.6.0

## 5.4.2

### Patch Changes

- cb9c0cc: Build on SDK 1.97.0, so picking a dataset no longer fails when the project holds an experiment design. The older SDK read every result-pool export as a column, and a design has no axes.
- Updated dependencies [cb9c0cc]
  - @platforma-open/milaboratories.top-antibodies.model@5.5.2

## 5.4.1

### Patch Changes

- 1e933ba: Keep pool text out of the block arguments

  The subtitle shows the input dataset's label, kept outside the block's arguments, so
  opening the block no longer changes its arguments and marks it and everything
  downstream stale. Existing blocks keep their subtitle and show stale once after the
  update. The init-params contract no longer carries `defaultBlockLabel`; templates that
  still contain it keep loading.

- Updated dependencies [1e933ba]
  - @platforma-open/milaboratories.top-antibodies.model@5.5.1

## 5.4.0

### Minor Changes

- 407f2a8: Mark columns that describe another clonotype, reached through a link such as the nearest known antibody or VDJ Integration, with a link icon. Hovering it says where the column came from. "Filter by" and "Rank by" list these columns last, and the table, Manage Columns and filters show the icon too. Update to SDK 1.86.0.

  Fix a filter or rank showing a different column after its selected column disappeared upstream.

### Patch Changes

- Updated dependencies [407f2a8]
  - @platforma-open/milaboratories.top-antibodies.model@5.5.0

## 5.3.1

### Patch Changes

- 562c7c8: Update tools version
- Updated dependencies [562c7c8]
  - @platforma-open/milaboratories.top-antibodies.model@5.4.1

## 5.3.0

### Minor Changes

- 04a7d27: Balanced ranking, alongside the ranking the block already had

  Ranking criteria have always applied in priority order, the second one separating only the sequences that tied exactly on the first. For continuous values exact ties are vanishingly rare, so every criterion after the first was effectively inert. **Balanced score** is a second way to rank: each criterion carries a weight and leads are selected by one combined score, so every criterion has a say.

  **Priority stays the default**, for saved projects and for newly added blocks alike, so no project moves to the new ranking on its own. A **Priority** / **Balanced** tab beside "Choose the best sequences by" picks between the two; the criteria list is shared, so switching back and forth costs nothing.

  In **Priority**, criteria apply in sequence and a row's position is its priority — drag a row to change it. **This release makes that true.** Until now a row's position was overridden by what the criterion measured: criteria on whole clusters ran before criteria carried over a linker, which ran before criteria on single sequences, and criteria from different clusterings ran in the order the clusterings happened to be found. Criteria now apply in exactly the order they appear. A saved project whose criteria were not already in that old order can select different leads after this upgrade; one ranking on a single criterion is unaffected.

  In **Balanced**:

  - Every ranking row gains an editable weight, with a read-only percentage beside it showing that weight as a fraction of all the weights together — which is what the score multiplies by. Weights start equal, so a ranking left untouched is a balanced average of its criteria.
  - Values are replaced by their rank before weighting, so criteria measured in different units combine meaningfully and a weight means the same thing whatever a criterion's raw scale. Equal values score equally. A missing value scores level with the worst value present and loses the resulting tie to a sequence that was measured, so it still ranks last without being dropped from selection.
  - Scaling every weight by the same factor changes nothing — only the balance between them counts. A weight must be above 0 and at most 1000; to stop a criterion counting, remove its row rather than zeroing it.
  - Diversification is unchanged; the combined score is simply what it ranks and interleaves by.

  Also in this release, in both modes: the "Rank by" dropdown groups columns by whether they act on whole clusters or on single sequences, and the Settings panel is wider to better display compound labels.

  "Diversify by" now names every clustering it offers after the block that produced it. It previously recognised clustering blocks from a fixed list, so GLIPH2 Clustering and clusTCR Clustering were offered as a bare "Cluster", and a clustering run on top of another clustering was labelled with the name of the one underneath.

### Patch Changes

- 679eee2: Name a filter or ranking whose column is not in the options "Column not available"

  The row read "Set filter" or "Set rank", as if nothing had been chosen, while it still holds the
  user's column and settings — for example while that column's source block re-runs.

- 05aba62: Show the "Computing the preset defaults" message only while presets are computing

  While the selected dataset was still being produced upstream, the message stayed up for as long
  as that block ran, often minutes, though nothing was being computed. It now appears only once the
  dataset is available; until then the dataset dropdown's spinner shows the wait.

- Updated dependencies [c9705dd]
- Updated dependencies [b9c60fa]
- Updated dependencies [9b21f68]
- Updated dependencies [05aba62]
- Updated dependencies [04a7d27]
  - @platforma-open/milaboratories.top-antibodies.model@5.4.0

## 5.2.1

### Patch Changes

- Updated dependencies [b80df8b]
  - @platforma-open/milaboratories.top-antibodies.model@5.3.1

## 5.2.0

### Minor Changes

- bb3d0dc: Support dataset filters from Repertoire Labeling and other subset columns

  - Any subset column, Repertoire Labeling tags included, can now be picked as the dataset filter. The picked filter is no longer offered again in the filter list.
  - Default filters, ranking and presets follow the dataset filter: columns computed on the same subset are preferred, with the full-data version as fallback; a full-data run never defaults to subset columns, and columns from a different subset are never defaults.
  - The diversification default follows the same rule, and clusterings run on a subset show the subset name in their label.
  - Changing the dataset filter re-applies the defaults, resets the preset to None and clears the diversification column, as a dataset change does.
  - "Reset to defaults" is disabled while the defaults for a new dataset or filter are still being computed, and an info message asks to wait meanwhile.
  - The exported selection's trace starts from the dataset filter when one is set, so it names the subset.
  - Fewer result-pool discoveries per dataset change: the filter and ranking lists reuse one discovery, and two unused outputs were removed.

### Patch Changes

- Updated dependencies [bb3d0dc]
  - @platforma-open/milaboratories.top-antibodies.model@5.3.0

## 5.1.2

### Patch Changes

- Updated dependencies [3e6949a]
  - @platforma-open/milaboratories.top-antibodies.model@5.2.2

## 5.1.1

### Patch Changes

- Updated dependencies [05bc0e8]
  - @platforma-open/milaboratories.top-antibodies.model@5.2.1

## 5.1.0

### Minor Changes

- e18e0fb: Hide the multiple sequence alignment entry point for peptide datasets, including the table cell button.

### Patch Changes

- Updated dependencies [e18e0fb]
  - @platforma-open/milaboratories.top-antibodies.model@5.2.0

## 5.0.9

### Patch Changes

- Updated dependencies [593bd34]
  - @platforma-open/milaboratories.top-antibodies.model@5.1.6

## 5.0.8

### Patch Changes

- Updated dependencies [1814a49]
  - @platforma-open/milaboratories.top-antibodies.model@5.1.5

## 5.0.7

### Patch Changes

- 05343d4: Report a bare antibody set as antibody, not peptide

  Three producers key on `pl7.app/variantKey` and only the run-id in the axis domain separates
  them. A bare antibody set from import-vdj-data was reported as the peptide modality: its
  sequence-space section read "Peptide Space" and the preset picker offered only the peptide
  preset.

  Provenance and "supports the gene-based analyses" were the same test, and they are not the same
  question. They are now separate. An imported antibody set is a receptor dataset like any other —
  so it gets "Clonotype Space" and the full preset list — but it still does not get CDR3 V
  Spectratype or V/J Gene Usage, because nothing aligned its sequences to a reference and there are
  no V/J calls to plot. Same outcome as before for those two sections, now for the accurate reason.

  The discriminator is the run-id key in the record axis's domain rather than the axis name, which
  is what makes it survive the migration that moves every producer onto `pl7.app/variantKey`. How a
  receptor dataset was produced is deliberately not modelled: assembled from reads or uploaded as
  sequences, it is the same thing to this block.

  Peptide and amplicon inputs are unaffected.

- Updated dependencies [05343d4]
  - @platforma-open/milaboratories.top-antibodies.model@5.1.4

## 5.0.6

### Patch Changes

- 5a96d54: MILAB-6832: fix the UMAP graph, and update graph-maker, MSA and ANARCI

  `umapPf` handed result-pool columns to `createPFrameForGraphs` as block columns.
  `getRelatedColumns` registers the result pool as a provider alongside those
  columns, and both sides mint the same global id, so any UMAP column reachable
  from the pool aborted the whole pFrame with "Duplicate column id ... in provider
  ResultPool". Where the projection did not integrate with the input anchor there
  was no crash and no plot either — the output silently returned nothing.

  The pFrame is now built from anchored discovery over the UMAP column specs,
  unioned per column, plus the columns themselves. Anchors are specs rather than
  ids, so the pool's own copy can no longer collide, and the pFrame holds what
  joins the columns the graph puts on X and Y. `umapPcols` moves from anchored
  discovery to a plain filter, so the column list and the pFrame cover the same
  set: anchored discovery required the UMAP axis to carry the input anchor axis'
  full identity, and a projection keyed on a domain-subset of it was dropped.

  The UMAP, spectratype and selection-stage pages set `noBodyGutters` on
  `PlBlockPage`, so each plot fills its page.

  graph-maker 1.4.8 -> 1.7.2, multi-sequence-alignment 1.47.18 -> 1.47.24 and
  software-anarci ^0.0.3 -> ^1.0.1. software-anarci 1.0.1 records
  `docker.entrypoint` in its descriptor, which a Kubernetes pod spec needs — the
  pod overrides the image ENTRYPOINT, so without it the conda environment was
  never activated on server deployments.

  The ANARCI step's output placeholders are marked `writable`. It pre-creates
  `anarci.csv_H.csv` / `anarci.csv_KL.csv` so `saveFile` always finds them, then
  ANARCI writes to those same names; staged files are read-only by default, so on
  server deployments ANARCI died with
  `[Errno 13] Permission denied: 'anarci.csv_H.csv'`.

- Updated dependencies [5a96d54]
  - @platforma-open/milaboratories.top-antibodies.model@5.1.3

## 5.0.5

### Patch Changes

- 931d9b9: Presence-only columns admit presence predicates only, and are no longer offered for ranking
- Updated dependencies [931d9b9]
  - @platforma-open/milaboratories.top-antibodies.model@5.1.2

## 5.0.4

### Patch Changes

- Updated dependencies [846f9eb]
  - @platforma-open/milaboratories.top-antibodies.model@5.1.1

## 5.0.3

### Patch Changes

- f0dd8ff: Deep-copy preset defaults so outputs changes don't rewrite saved rows

## 5.0.2

### Patch Changes

- ed82ed4: Update `@platforma-sdk` to 1.81.x and migrate the block model to the new column-access mechanism.

  The removed `ColumnCollectionBuilder` / `ColumnMatch` / `ArrayColumnProvider` APIs are replaced by the host-driven `ColumnsCollection` + `ColumnRecipe` API: column discovery and filtering run host-side via `discover`/`filter` selectors, and specs are fetched on demand through `getSpec()` instead of being pulled eagerly into the sandbox. The main table's `createPlDataTableV3` display rules move from `(spec) => boolean` lambdas to host-side `ColumnSelector`s. No user-facing behavior change intended.

  Follow-ups for 1.81: the renamed predicates (`isColumnLazy` → `isDataColumn`), the `LinkerParts` shape now passed to the `linker` label formatter, and `umapPf` / `umapPcols` moving off the deprecated `ctx.resultPool.getAnchoredPColumns` + `TreeNodeAccessor.getPColumns()` onto anchored `ColumnsCollection` discovery. Every `PlRef` → spec read goes through `getSpecByRef`, which absorbs the `ColumnAbsentError` that `Column(ref)` throws where `ctx.resultPool.getPColumnSpecByRef` used to return `undefined`.

  The filter/ranking wire format stays a leaf `PObjectId`: `matchToColumnId` reduces the discovered recipe id via `extractPObjectId`, and `dedupByLeafId` collapses reachability variants to one entry per column the way the old `findColumns` did. `bundleBuilder.addSingle` resolves a global `PObjectId` by ref and has no branch for the `ColumnDiscoveredId` a linker-reached hit carries, so persisted selections and the workflow keep working unchanged. Putting the full `ColumnUniversalId` on the wire needs an `__isDiscovered` branch in `addSingle` and in `processColumnId` first.

  Drop the dead `anchorName` field from `ScopedColumnId`, along with the unused `ScopedColumn` / `Column` types. `anchorName` was always the literal `"main"` and only mattered while the wire value was an anchored query id; nothing on the workflow side reads it, and the two UI lookups that filtered on it were selecting the first option in a list where every entry carried the same value. **This changes the shape of `BlockArgs`, so existing projects re-run the workflow once.** Stored `BlockData` keeps the field as an inert leftover — no migration needed.

  `getSpecByRef` guards on the column's resolution status instead of catching `ColumnAbsentError`, keeping exceptions out of the control flow. A missing column stays silently ignored, as before: the block works with whatever the upstream graph provides, and the `absent` status occurs in normal configurations.

- Updated dependencies [516b70b]
- Updated dependencies [ed82ed4]
  - @platforma-open/milaboratories.top-antibodies.model@5.1.0

## 5.0.1

### Patch Changes

- ac31c31: Migrate projects that ranked by the removed built-in In Vivo Score: the stale ranking column is dropped and a one-time notice points to the Repertoire Score block, which now produces the score
- Updated dependencies [ac31c31]
  - @platforma-open/milaboratories.top-antibodies.model@5.0.1

## 5.0.0

### Major Changes

- 583b0ec: Remove old in vivo score and enable default ranking by repertoire score in "in Vivo" preset

### Patch Changes

- Updated dependencies [583b0ec]
  - @platforma-open/milaboratories.top-antibodies.model@5.0.0

## 4.3.4

### Patch Changes

- 03894ab: Keep filter and ranking options available while an upstream block is recalculating.

  Previously the filter/ranking config outputs were `retentive`, so a freshly-configured Lead Selection block showed no filter options (an empty, spinning "Filter by" dropdown) for the entire time any upstream block was running. The config outputs now recompute from the currently-available columns instead, so the options stay populated. Selecting a column whose producer is still recalculating is safe — running the block waits for that upstream to finish before executing.

  Also migrates the block onto the canonical structurer layout and upgrades the SDK toolchain (block-tools, tengo-builder).

- Updated dependencies [03894ab]
  - @platforma-open/milaboratories.top-antibodies.model@4.3.4

## 4.3.3

### Patch Changes

- f756694: Polish for `synthetic-repertoire-profiler` (amplicon) variant datasets. The block already handled amplicon functionally (variantKey routes down the non-VDJ path); these are labeling/scoping fixes only:

  - The sequence-space section is labeled "Variant Space" for amplicon input (axis domain `pl7.app/repertoire/extractionRunId`), instead of "Peptide Space".
  - The preset chip is labeled "Variant" for amplicon (the preset value stays `peptide`, so preset application is unchanged).
  - Centroid origin-cluster hiding now also reads `pl7.app/repertoire/extractionRunId`, so an amplicon centroid dataset's origin cluster is hidden as it is for peptide centroids.

  The `modality` output intentionally still reports `peptide` for amplicon — that value drives the correct non-VDJ preset/sampling behavior in the UI.

- Updated dependencies [f756694]
  - @platforma-open/milaboratories.top-antibodies.model@4.3.3

## 4.3.2

### Patch Changes

- Updated dependencies [5f9643d]
  - @platforma-open/milaboratories.top-antibodies.model@4.3.2

## 4.3.1

### Patch Changes

- a7b65c0: No Op Change To Unblock
- Updated dependencies [a7b65c0]
  - @platforma-open/milaboratories.top-antibodies.model@4.3.1

## 4.3.0

### Minor Changes

- 0a06331: New changeset

### Patch Changes

- Updated dependencies [0a06331]
- Updated dependencies [76621cc]
  - @platforma-open/milaboratories.top-antibodies.model@4.3.0

## 4.2.4

### Patch Changes

- Updated dependencies [2b913d6]
  - @platforma-open/milaboratories.top-antibodies.model@4.2.4

## 4.2.3

### Patch Changes

- Updated dependencies [b294bfc]
  - @platforma-open/milaboratories.top-antibodies.model@4.2.3

## 4.2.2

### Patch Changes

- Updated dependencies [25fc14f]
  - @platforma-open/milaboratories.top-antibodies.model@4.2.2

## 4.2.1

### Patch Changes

- Updated dependencies [16db3ce]
- Updated dependencies [f17abee]
  - @platforma-open/milaboratories.top-antibodies.model@4.2.1

## 4.2.0

### Minor Changes

- 8edddd1: Add dataset selector with optional filter dropdown. Replaces the plain dataset dropdown with `PlDatasetSelector`, and inner-joins the selected filter column into the clone table so it narrows every downstream stage (final clonotypes, spectratype, Kabat).

### Patch Changes

- Updated dependencies [8edddd1]
  - @platforma-open/milaboratories.top-antibodies.model@4.2.0

## 4.1.5

### Patch Changes

- Updated dependencies [73fbf24]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.5

## 4.1.4

### Patch Changes

- f4fb49e: Update SDK
- Updated dependencies [f4fb49e]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.4

## 4.1.3

### Patch Changes

- c1cdb27: Revert udpate
- Updated dependencies [c1cdb27]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.3

## 4.1.2

### Patch Changes

- 0b07f15: update dependencies
- 2eff103: Update dependencies
- Updated dependencies [0b07f15]
- Updated dependencies [2eff103]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.2

## 4.1.1

### Patch Changes

- c85f63a: SDK update
- Updated dependencies [c85f63a]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.1

## 4.1.0

### Minor Changes

- b812c7d: Track which filter step eliminated each clonotype (or marks it as a
  survivor) and visualize the attrition in a new Selection page. The
  sample-clonotypes script emits a selectionStage column per clone; the
  workflow exposes it as selectionStagePf, and the block UI renders it
  via GraphMaker's selection chart type.

### Patch Changes

- Updated dependencies [b812c7d]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.0

## 4.0.3

### Patch Changes

- 4855fff: dont show column header linker postfix and update sdk
- Updated dependencies [4855fff]
  - @platforma-open/milaboratories.top-antibodies.model@4.0.3

## 4.0.2

### Patch Changes

- 461999c: Fix minor issues
- Updated dependencies [2a2533d]
- Updated dependencies [461999c]
  - @platforma-open/milaboratories.top-antibodies.model@4.0.2

## 4.0.1

### Patch Changes

- Updated dependencies [dd754ae]
  - @platforma-open/milaboratories.top-antibodies.model@4.0.1

## 4.0.0

### Major Changes

- 1c1c7c1: Support peptides

### Patch Changes

- Updated dependencies [1c1c7c1]
  - @platforma-open/milaboratories.top-antibodies.model@4.0.0

## 3.0.7

### Patch Changes

- Updated dependencies [2963224]
  - @platforma-open/milaboratories.top-antibodies.model@3.2.0

## 3.0.6

### Patch Changes

- Updated dependencies [9faee69]
  - @platforma-open/milaboratories.top-antibodies.model@3.1.1

## 3.0.5

### Patch Changes

- Updated dependencies [23ba36d]
  - @platforma-open/milaboratories.top-antibodies.model@3.1.0

## 3.0.4

### Patch Changes

- 3e9c9ef: bump sdk for fix table query
- Updated dependencies [3e9c9ef]
  - @platforma-open/milaboratories.top-antibodies.model@3.0.3

## 3.0.3

### Patch Changes

- Updated dependencies [8fcb373]
  - @platforma-open/milaboratories.top-antibodies.model@3.0.2

## 3.0.2

### Patch Changes

- d6674b7: Fix MSA sequence selection for single cell data

## 3.0.1

### Patch Changes

- 3229116: SDK update
- Updated dependencies [3229116]
  - @platforma-open/milaboratories.top-antibodies.model@3.0.1

## 3.0.0

### Major Changes

- c2c2b06: VDJ Integration support, BlockV3 api migration

### Patch Changes

- Updated dependencies [c2c2b06]
  - @platforma-open/milaboratories.top-antibodies.model@3.0.0

## 2.2.1

### Patch Changes

- 199e95d: Updated dependencies
- Updated dependencies [199e95d]
  - @platforma-open/milaboratories.top-antibodies.model@2.2.1

## 2.2.0

### Minor Changes

- f54202c: Add isNA/isNotNA filter types for lead selection filters

  Columns with discrete allowed values (like Structural Liabilities with None/Low/Medium/High) previously only offered "Is one of" / "Is not one of" filter types, making it impossible to filter by empty/NA values. Now all column types (numeric, string, and discrete) include "Is empty (NA)" and "Is not empty (NA)" filter options.

### Patch Changes

- Updated dependencies [f54202c]
  - @platforma-open/milaboratories.top-antibodies.model@2.2.0

## 2.1.3

### Patch Changes

- 5ba7988: Fix MSA sequence selection

## 2.1.2

### Patch Changes

- fac7dd3: update dependencies

## 2.1.1

### Patch Changes

- d80f198: fix filter options, update dependencies
- Updated dependencies [d80f198]
  - @platforma-open/milaboratories.top-antibodies.model@2.1.1

## 2.1.0

### Minor Changes

- 84a7fe5: Deal with ANARCI numbering issues

### Patch Changes

- Updated dependencies [84a7fe5]
  - @platforma-open/milaboratories.top-antibodies.model@2.1.0

## 2.0.6

### Patch Changes

- 1e872e3: Allow in filter options multiple choice filters without defaul valuet
- Updated dependencies [1e872e3]
  - @platforma-open/milaboratories.top-antibodies.model@2.0.4

## 2.0.5

### Patch Changes

- 140ce30: Support custom block label

## 2.0.4

### Patch Changes

- Updated dependencies [f5800e7]
  - @platforma-open/milaboratories.top-antibodies.model@2.0.3

## 2.0.3

### Patch Changes

- 1cca83c: Fix NaN parsing for number filters

## 2.0.2

### Patch Changes

- Updated dependencies [592b8dd]
  - @platforma-open/milaboratories.top-antibodies.model@2.0.2

## 2.0.1

### Patch Changes

- Updated dependencies [60a81eb]
  - @platforma-open/milaboratories.top-antibodies.model@2.0.1

## 2.0.0

### Major Changes

- 590699a: Introduce diverisified ranking, in-vivo score estimation and workflow presets

### Patch Changes

- Updated dependencies [590699a]
  - @platforma-open/milaboratories.top-antibodies.model@2.0.0

## 1.13.15

### Patch Changes

- f1d0c04: Fix of the error with white screen

## 1.13.14

### Patch Changes

- Updated dependencies [c112c60]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.11

## 1.13.13

### Patch Changes

- Updated dependencies [7db9d6c]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.10

## 1.13.12

### Patch Changes

- 65cbdd5: Minor fix to prevent leads spec multiple match

## 1.13.11

### Patch Changes

- ff606b5: Implement multi-selection filters
- Updated dependencies [ff606b5]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.9

## 1.13.10

### Patch Changes

- Updated dependencies [748d512]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.8

## 1.13.9

### Patch Changes

- a197d00: Update SDK
- Updated dependencies [a197d00]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.7

## 1.13.8

### Patch Changes

- Updated dependencies [dda8ecc]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.6

## 1.13.7

### Patch Changes

- 9cb3d0b: Update block label
- Updated dependencies [9cb3d0b]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.5

## 1.13.6

### Patch Changes

- 2812db7: regard 0 az value

## 1.13.5

### Patch Changes

- 6a912d1: Show running state for tables and graphs
- Updated dependencies [6a912d1]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.4

## 1.13.4

### Patch Changes

- Updated dependencies [accb214]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.3

## 1.13.3

### Patch Changes

- 1ec3ac8: Make KABAT columns visible by default
- Updated dependencies [1ec3ac8]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.2

## 1.13.2

### Patch Changes

- 5ab7052: Downgrade UI SDK version

## 1.13.1

### Patch Changes

- 0b57c1b: Show only specific columns be default: Clone, Cluster Id, AA sequence and filter/rank columns
- Updated dependencies [0b57c1b]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.1

## 1.13.0

### Minor Changes

- b201aaf: Improve cluster ranking, improve performance

### Patch Changes

- Updated dependencies [b201aaf]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.0

## 1.12.0

### Minor Changes

- 4ecbe6b: Improve cluster-based ranking

### Patch Changes

- Updated dependencies [4ecbe6b]
  - @platforma-open/milaboratories.top-antibodies.model@1.14.0

## 1.11.0

### Minor Changes

- 00143a9: multiple clustering blocks fix, columns names fix, dependencies updates

### Patch Changes

- Updated dependencies [00143a9]
  - @platforma-open/milaboratories.top-antibodies.model@1.13.0

## 1.10.2

### Patch Changes

- 10883fc: Fix “UpdateSerializer.run error, retrying... Error: An object could not be cloned” when changing filters

## 1.10.1

### Patch Changes

- b99b7ba: Revert optimization changes

## 1.10.0

### Minor Changes

- 532b9ed: Block performance optimization

## 1.9.3

### Patch Changes

- 89154a2: use moved pl-multi-sequence-alignment

## 1.9.2

### Patch Changes

- 9245274: Fix filter issues related to data types

## 1.9.1

### Patch Changes

- Updated dependencies [3825a42]
  - @platforma-open/milaboratories.top-antibodies.model@1.12.0

## 1.9.0

### Minor Changes

- ccc8076: kabat numbering added

### Patch Changes

- Updated dependencies [ccc8076]
  - @platforma-open/milaboratories.top-antibodies.model@1.11.0

## 1.8.11

### Patch Changes

- Updated dependencies [44895be]
  - @platforma-open/milaboratories.top-antibodies.model@1.10.3

## 1.8.10

### Patch Changes

- d8318f4: Recover original filter value after resetting filters
- 65e8749: Minor bugs correction and SDK update
- Updated dependencies [65e8749]
  - @platforma-open/milaboratories.top-antibodies.model@1.10.2

## 1.8.9

### Patch Changes

- edbd894: technical release
- 6dc2d2b: technical release
- e581493: technical release
- 1c26f0d: technical release
- Updated dependencies [edbd894]
- Updated dependencies [6dc2d2b]
- Updated dependencies [e581493]
- Updated dependencies [1c26f0d]
  - @platforma-open/milaboratories.top-antibodies.model@1.10.1

## 1.8.8

### Patch Changes

- Updated dependencies [67443d9]
  - @platforma-open/milaboratories.top-antibodies.model@1.10.0

## 1.8.7

### Patch Changes

- b9198fe: update graph-maker version

## 1.8.6

### Patch Changes

- technical release
- Updated dependencies
  - @platforma-open/milaboratories.top-antibodies.model@1.9.4

## 1.8.5

### Patch Changes

- Updated dependencies [020a5b4]
  - @platforma-open/milaboratories.top-antibodies.model@1.9.3

## 1.8.4

### Patch Changes

- 2e6e7c9: Label update and minor fix

## 1.8.3

### Patch Changes

- 22b01ef: Updated SDK to support polars.
- Updated dependencies [22b01ef]
  - @platforma-open/milaboratories.top-antibodies.model@1.9.2

## 1.8.2

### Patch Changes

- 878a86a: Update packages versions
- Updated dependencies [878a86a]
  - @platforma-open/milaboratories.top-antibodies.model@1.9.1

## 1.8.1

### Patch Changes

- 10e479d: update graph-maker verison

## 1.8.0

### Minor Changes

- c282203: Improved block performance. Fixed increasing ranking order and cluster size ranking

## 1.7.1

### Patch Changes

- Updated dependencies [b499ab2]
  - @platforma-open/milaboratories.top-antibodies.model@1.9.0

## 1.7.0

### Minor Changes

- a435169: Move filters to settings and add prerun

### Patch Changes

- Updated dependencies [a435169]
  - @platforma-open/milaboratories.top-antibodies.model@1.8.0

## 1.6.0

### Minor Changes

- 456ba67: Use ui state for ranking metadata

### Patch Changes

- Updated dependencies [456ba67]
  - @platforma-open/milaboratories.top-antibodies.model@1.7.0

## 1.5.1

### Patch Changes

- 28648b0: MSA updates

## 1.5.0

### Minor Changes

- 792dea6: Migrate to PlElementList

### Patch Changes

- f0a7b9b: Upgrade to use latest PlAgDataTableV2 update
- Updated dependencies [792dea6]
- Updated dependencies [f0a7b9b]
  - @platforma-open/milaboratories.top-antibodies.model@1.6.0

## 1.4.3

### Patch Changes

- 3e10e03: update graph-maker version

## 1.4.2

### Patch Changes

- 5877b1b: Update PlAgDataTableV2 usage

## 1.4.1

### Patch Changes

- 44c4b32: PlAgDataTableV2 upgrade
- Updated dependencies [44c4b32]
  - @platforma-open/milaboratories.top-antibodies.model@1.5.1

## 1.4.0

### Minor Changes

- 4b1a662: Support batch system and small fix

## 1.3.0

### Minor Changes

- bf454d4: Default ranking column in case user does not select one
- 4990fd8: Fix empty top and ranking cases

### Patch Changes

- Updated dependencies [bf454d4]
- Updated dependencies [4990fd8]
  - @platforma-open/milaboratories.top-antibodies.model@1.5.0

## 1.2.4

### Patch Changes

- b280c5c: Use embedded kalign

## 1.2.3

### Patch Changes

- 43ca870: Fix umap page

## 1.2.2

### Patch Changes

- b1e9b63: Wrap PlMultiSequenceAlignment in a modal

## 1.2.1

### Patch Changes

- Updated dependencies [2e24f7a]
  - @platforma-open/milaboratories.top-antibodies.model@1.4.0

## 1.2.0

### Minor Changes

- 5ee90ac: Add CDR3 spectratype

### Patch Changes

- Updated dependencies [5ee90ac]
  - @platforma-open/milaboratories.top-antibodies.model@1.3.0

## 1.1.5

### Patch Changes

- a378bfd: Limit the number of rows shown in a multiple alignment component to 1000 (temp fix)

## 1.1.4

### Patch Changes

- 4a3f480: Speed up the highlighting algorithm

## 1.1.3

### Patch Changes

- 4319244: Fix higlighting algorithm and speed up a little

## 1.1.2

### Patch Changes

- 339a780: Main backbone
- Updated dependencies [339a780]
  - @platforma-open/milaboratories.top-antibodies.model@1.2.1

## 1.1.1

### Patch Changes

- Updated dependencies [1990e84]
  - @platforma-open/milaboratories.top-antibodies.model@1.2.0

## 1.1.0

### Minor Changes

- 208de2a: First version

### Patch Changes

- Updated dependencies [208de2a]
  - @platforma-open/milaboratories.top-antibodies.model@1.1.0
