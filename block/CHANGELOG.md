# @platforma-open/milaboratories.top-antibodies

## 5.1.6

### Patch Changes

- b488f76: Bring back the columns reached through a link (clusters, lineages, VDJ integration, the nearest known antibody) in the filter and ranking options and in the result table. Since 5.1.5 none of them were found: the guard against per-sample linkers removed every linker before discovery. It now drops only the columns reached through a per-sample linker.

  Stop listing every linked column under "Cluster metrics" in the "Rank by" dropdown. Columns of another dataset now sit in their own "Linked metrics" group, and "Cluster metrics" holds only columns on a cluster axis.

## 5.1.5

### Patch Changes

- a68a150: Keep per-sample columns out of the result table, as the filter and ranking options already did, and stop column discovery from walking through linkers that carry the sample axis. In single-cell data the cell linker made the table repeat every clonotype once per cell for each column reached through it, which multiplied rows and could exhaust memory.

## 5.1.4

### Patch Changes

- 016598c: The block can now take params onto an existing block: the dataset, preset, ranking and filters are set as the params say, while the table and graph views stay, and ranking and filter cards on the same column keep their open or closed state.
- 3533dc1: Update the block test SDK to 1.97.3.

## 5.1.3

### Patch Changes

- b328437: Update workflow SDK

## 5.1.2

### Patch Changes

- 7176af3: Request CPU and memory for the ANARCI and Kabat steps, so "Apply Kabat numbering" still runs on workflow SDK 7, which refuses a command without them.
- cb9c0cc: Build on SDK 1.97.0, so picking a dataset no longer fails when the project holds an experiment design. The older SDK read every result-pool export as a column, and a design has no axes.

## 5.1.1

### Patch Changes

- dfb116c: Fix the table failing with a discoverColumns error when filters or ranking use enrichment columns, as the in vitro preset does.

## 5.1.0

### Minor Changes

- 407f2a8: Mark columns that describe another clonotype, reached through a link such as the nearest known antibody or VDJ Integration, with a link icon. Hovering it says where the column came from. "Filter by" and "Rank by" list these columns last, and the table, Manage Columns and filters show the icon too. Update to SDK 1.86.0.

  Fix a filter or rank showing a different column after its selected column disappeared upstream.

## 5.0.1

### Patch Changes

- 562c7c8: Update tools version

## 5.0.0

### Major Changes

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

- c9705dd: Restore cluster-level enrichment scores in preset defaults

  Restricting default seeding to the selected dataset's own axes excluded every column reached
  through a link, not only columns of another dataset. When Enrichment Analysis ran on clusters,
  Max Log2FC and Enrichment Quality dropped out of the In Vitro default filters and rankings, and
  In Vitro was no longer auto-detected.

  A score now seeds defaults when it resolves to one value per record of the selected dataset,
  directly or through that dataset's own links (clusters, lineages), and neither the score nor
  any link on its path is keyed by another dataset's records. Columns of a dataset joined by VDJ
  Integration still stay out of the defaults and remain available in the dropdowns.

- 679eee2: Name a filter or ranking whose column is not in the options "Column not available"

  The row read "Set filter" or "Set rank", as if nothing had been chosen, while it still holds the
  user's column and settings — for example while that column's source block re-runs.

- b9c60fa: Update the workflow preset list as soon as a dataset is selected

  The list of presets follows the dataset's modality, which was a retentive output: it published
  only once every output of the block had settled, seconds after the filter and ranking defaults
  were already shown. The modality, the peptide flag and the dataset spec are now live and update
  together with the defaults.

- 9b21f68: Give each preset's default rankings and filters a fixed order

  A preset's starting criteria and filters were listed in whatever order they were discovered upstream. For rankings that order decided their priority, and it could shift as a project gained blocks. Each preset now declares both lists in the order they apply.

  **Rankings**

  - **In Vivo** — Repertoire score, then Developability cost.
  - **In Vitro** and **Peptide** — Max Log2FC, then Max Frequency, then Developability cost, with a per-comparison Log2FC after those for each comparison Enrichment Analysis was asked to export.

  Max Frequency sits ahead of Developability cost because it is the first criterion measured per sequence. When Enrichment Analysis runs on clusters, every sequence in a cluster carries the same Max Log2FC, so the criterion after it is what orders sequences inside a cluster — and only a per-sequence value can do that, which is what keeps a barely-present member of an enriched cluster away from the top.

  **Filters**

  - **In Vivo** — Fraction CDR mutations, nMutations, Developability risk, Is Productive.
  - **In Vitro** and **Peptide** — Binding Specificity, Enrichment Quality, Max Log2FC, per-comparison Log2FC, Developability risk, Is Productive.

  The two mutation filters keep the stricter cutoffs the In Vivo preset has always applied, and they now lead the list instead of being appended after it.

  Criteria or filters sharing a position are ordered by the label they show, so related columns stay together — the per-comparison fold changes, for instance. Two columns that share a position _and_ a label, as happens when a project runs two Enrichment Analysis blocks, keep a stable order between runs rather than following whichever was discovered first.

  Saved projects keep the lists they already have; the new order applies when a preset seeds its defaults, so to a newly added block or after **Reset to defaults**.

  The peptide preset previously started with every numeric score column rather than a chosen set; it now starts with the same criteria and filters as In Vitro. A peptide project carrying none of those metrics gets no pre-filled criteria, where before it got whatever scores it had — and a project whose filter set changes selects a different set of sequences. Any score column left out of a preset's defaults is still available to add by hand.

- 05aba62: Show the "Computing the preset defaults" message only while presets are computing

  While the selected dataset was still being produced upstream, the message stayed up for as long
  as that block ran, often minutes, though nothing was being computed. It now appears only once the
  dataset is available; until then the dataset dropdown's spinner shows the wait.

## 4.6.1

### Patch Changes

- b80df8b: Name Lineage Trees clusterings in the diversification dropdown by their own label instead of "Cluster".

## 4.6.0

### Minor Changes

- f1d6511: Scale the filter step's memory with the clone table size (32x the parquet, 16-128 GiB) so larger datasets fit in memory

## 4.5.0

### Minor Changes

- bb3d0dc: Support dataset filters from Repertoire Labeling and other subset columns

  - Any subset column, Repertoire Labeling tags included, can now be picked as the dataset filter. The picked filter is no longer offered again in the filter list.
  - Default filters, ranking and presets follow the dataset filter: columns computed on the same subset are preferred, with the full-data version as fallback; a full-data run never defaults to subset columns, and columns from a different subset are never defaults.
  - The diversification default follows the same rule, and clusterings run on a subset show the subset name in their label.
  - Changing the dataset filter re-applies the defaults, resets the preset to None and clears the diversification column, as a dataset change does.
  - "Reset to defaults" is disabled while the defaults for a new dataset or filter are still being computed, and an info message asks to wait meanwhile.
  - The exported selection's trace starts from the dataset filter when one is set, so it names the subset.
  - Fewer result-pool discoveries per dataset change: the filter and ranking lists reuse one discovery, and two unused outputs were removed.

## 4.4.3

### Patch Changes

- bf7ee63: Hide the Clonotype Space page when no upstream clonotype-space block has produced UMAP columns

## 4.4.2

### Patch Changes

- 05bc0e8: Stop exporting templates the block's kind refuses. A block whose stored data still held the old joined `anchor::preset` string in `filtersInitializedForAnchor` / `rankingsInitializedForAnchor` exported it as is, and applying the template failed with "'filtersInitializedForAnchor' must be an object of { anchor, preset }". A new data migration splits any such string again, and template export writes the two slots in the `{ anchor, preset }` form either way.

## 4.4.1

### Patch Changes

- 6ff61bc: Update SDK: PlAgDataTableV2 no longer recreates its grid in an endless loop

## 4.4.0

### Minor Changes

- e18e0fb: Hide the multiple sequence alignment entry point for peptide datasets, including the table cell button.

## 4.3.6

### Patch Changes

- 99a29ca: Rank numeric columns as numbers, and rank a missing value last in its own column

  The clone table writes a missing number as "". A ranking column with one missing
  value reaches the sampler as a string column. The sampler cast that column back
  to Float64 with a strict cast. The strict cast raised on "". The sampler swallowed
  the error and sorted the column as text. Ranking by Overall Log2FC from highest
  put the largest value, 10.15, at rank 475, behind every single-digit value.

  The cast is now non-strict. "" and any text that is not a number become null.

  inf ranks as the largest value and -inf as the smallest, so each sits at one end
  of the scale. NaN has no place on the scale, so it becomes null and ranks with
  "", behind -inf. A NaN in a column that is already numeric gets the same
  treatment.

  A clonotype with no usable value stays in the selection. It ranks last in the
  column where its value is missing, in either direction. It keeps its position on
  every other ranking criterion. A clonotype with no diversification group is still
  dropped, because there is no group to spread it across.

## 4.3.5

### Patch Changes

- 593bd34: Seed preset defaults only from the selected dataset's own columns

  Default filters and rankings, and every workflow preset, were computed from every score column
  discovery could reach, including columns of another dataset joined through a linker such as the
  one VDJ Integration emits. A bulk dataset linked to a single-cell reference received default
  filters on the single-cell columns; every bulk clonotype without a match carried null there and
  was dropped at the first selection stage.

  Scores now qualify only when every axis of the column is an axis of the selected dataset.
  Linked columns remain in the filter and ranking dropdowns for explicit selection. All anchored
  discoveries in the model share one traversal scope.

## 4.3.4

### Patch Changes

- 3dc617e: Fix single-cell chain labelling in spectratype and V/J usage: slot A is Beta/Delta, slot B is Alpha/Gamma (matching the producer blocks), and the chain axis now carries canonical pl7.app/vdj/chain values

## 4.3.3

### Patch Changes

- 1814a49: Hide repertoire-labeling tags from the dataset picker's filter row

  The filter row offers a subset column that scopes the chosen dataset. It admitted every column
  annotated `pl7.app/isSubset`, so a repertoire-labeling block added one entry per label. A label
  is an analysis filter and not a dataset restriction, and the row grew with the label count.

  The row now rejects `pl7.app/tag`. The tags still reach the block's own filter list through
  `filterConfig`, which is where a scientist filters leads by a label.

## 4.3.2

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

## 4.3.1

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

## 4.3.0

### Minor Changes

- 5b6c053: Empty changeset release

## 4.2.2

### Patch Changes

- 846f9eb: Hide unneeded columns from main table

## 4.2.1

### Patch Changes

- 0f4d7a5: Release last changes

## 4.2.0

### Minor Changes

- 516b70b: Add the mandatory block kind and upgrade the SDK

  The block now declares a `kind/` package carrying its identity and its
  init-params contract — the fields a project template supplies to seed a new
  instance. The model consumes them in `init` and projects the same set back out
  via `templateParams`, so export and apply are inverses. The contract covers the
  input dataset selection, the workflow preset, the number of top clonotypes, the
  Kabat numbering toggle, the ranking and filter lists, the diversification
  column, the defaults-init slots and the block labels.

  The ranking and filter lists and the diversification column carry column
  identifiers naming a block of the project they were exported from, and `relocateBlockIds` points every one of them at the blocks of
  the project being built before the kind's parser or `init` see them — it walks
  plain strings as well as ref-shaped objects, so both halves of a
  `ScopedColumnId` arrive rewritten and canonical. `ScopedColumnId`, `RankingOrder`,
  `Filter` and the filter predicate union now live in the kind and are re-exported
  from the model, since the model depends on the kind and not the reverse.

  The two `…InitializedForAnchor` fields travel too, reshaped by a
  `Ver_2026_08_20` migration from one `JSON.stringify(anchor) + "::" + preset`
  string into `{ anchor: GlobalPObjectId, preset }`. That is what makes them work
  across projects: a canonically serialized `PlRef` parses as a column identifier
  and so gets relocated, while the preset beside it is left alone — the old joined
  form was unparseable and stranded naming the project it came from. The migration
  re-mints the anchor through `createGlobalPObjectId` rather than carrying the old
  bytes over, and the UI computes the key it compares against through the same
  helper: relocation re-canonicalizes the stored value, so a side still using
  `JSON.stringify` would stop matching for any ref whose keys are not already in
  alphabetical order. It stays one slot rather than one
  entry per preset, because there is one ranking list and one filter list: a
  stored preset differing from the current one is the signal that the lists belong
  to the other preset and must be replaced. With the anchor relocated, an applied
  block recognizes the carried lists as already applied and keeps them, instead of
  replacing them with the landing dataset's defaults.

  Left out: the table grid state, the four graph states and the alignment model,
  which are view state; and `inVivoScoreRemovedNotice`, which a migration sets for
  a project that lost the built-in in-vivo score.

  The facade now publishes with `--unstable`.

## 4.1.0

### Minor Changes

- ffff756: Require evidence that a clonotype was present in the target before ranking or filtering by cluster-level enrichment

  A cluster-level enrichment score describes the cluster, not its individual members, so a
  clonotype never observed in a target's selection rounds could still be selected as a lead.
  Selection now requires that clonotype's own Max Frequency in that target to be above zero,
  checked independently for each target.

  The Selection Plot shows this as a first funnel stage, "Observed in rounds". Existing
  projects will select fewer leads after re-running.

## 4.0.2

### Patch Changes

- ac31c31: Migrate projects that ranked by the removed built-in In Vivo Score: the stale ranking column is dropped and a one-time notice points to the Repertoire Score block, which now produces the score

## 4.0.1

### Patch Changes

- 13cd3b1: Fix diversification by cluster columns from 3d-structure-clustering

  Diversification silently did nothing when the selected cluster column came from a
  clustering block whose `clusterSize` column was not fetched into the bundle (e.g.
  3d-structure-clustering, which emits `pl7.app/structure/clustering/clusterSize`).
  `resolveClusterColumnHeader` returned a `clusterAxis_<idx>_0` header that only the
  cluster-size loop ever creates, so the sampler logged "Diversification column not
  found" and skipped diversification entirely. It now returns the linker's own
  `cluster_<idx>` header, which exists whenever the linker is in the clone table.

  Clonotypes with no cluster assigned are now excluded from selection again. They
  arrive in the clone table as empty strings — `parquetFileBuilder` writes missing
  values as `""` — so the existing `drop_nulls` guard never saw them and they leaked
  into the leads table after the clone table moved from an Inner to a Full join.

  Also widened the `clusterSizes` bundle query to match
  `pl7.app/structure/clustering/clusterSize`, making 3D cluster sizes available, and
  stopped the cluster-size loop from renaming an axis the linker loop already
  headered.

## 4.0.0

### Major Changes

- 583b0ec: Remove old in vivo score and enable default ranking by repertoire score in "in Vivo" preset

## 3.2.7

### Patch Changes

- 7af3f2d: Fix selectionStage PColumn build failure caused by empty clonotypeKey rows. The upstream Full join can emit secondary-axis (cluster/linker) rows not tied to any clonotype; their empty clonotypeKey collided on the single-axis selectionStage frame. filter.py now drops null/empty clonotypeKey rows from the selection-stage output.

## 3.2.6

### Patch Changes

- c8adf0f: Rebuild software with block-tools 2.12.7 so docker images publish to the trusted `containers.pl-open.science` registry instead of the untrusted `quay.io` (backend rejects quay images).

## 3.2.5

### Patch Changes

- c765278: Release software

## 3.2.4

### Patch Changes

- 03894ab: Keep filter and ranking options available while an upstream block is recalculating.

  Previously the filter/ranking config outputs were `retentive`, so a freshly-configured Lead Selection block showed no filter options (an empty, spinning "Filter by" dropdown) for the entire time any upstream block was running. The config outputs now recompute from the currently-available columns instead, so the options stay populated. Selecting a column whose producer is still recalculating is safe — running the block waits for that upstream to finish before executing.

  Also migrates the block onto the canonical structurer layout and upgrades the SDK toolchain (block-tools, tengo-builder).

## 3.2.3

### Patch Changes

- Updated dependencies [f756694]
  - @platforma-open/milaboratories.top-antibodies.model@4.3.3
  - @platforma-open/milaboratories.top-antibodies.ui@4.3.3

## 3.2.2

### Patch Changes

- Updated dependencies [5f9643d]
  - @platforma-open/milaboratories.top-antibodies.model@4.3.2
  - @platforma-open/milaboratories.top-antibodies.ui@4.3.2

## 3.2.1

### Patch Changes

- a7b65c0: No Op Change To Unblock
- Updated dependencies [a7b65c0]
  - @platforma-open/milaboratories.top-antibodies.model@4.3.1
  - @platforma-open/milaboratories.top-antibodies.ui@4.3.1
  - @platforma-open/milaboratories.top-antibodies.workflow@4.3.1

## 3.2.0

### Minor Changes

- 0a06331: New changeset
- 76621cc: Rank by Max Frequency (`pl7.app/maxFrequency`) by default in the in-vitro preset, alongside enrichment scores.

### Patch Changes

- Updated dependencies [0a06331]
- Updated dependencies [76621cc]
  - @platforma-open/milaboratories.top-antibodies.workflow@4.3.0
  - @platforma-open/milaboratories.top-antibodies.model@4.3.0
  - @platforma-open/milaboratories.top-antibodies.ui@4.3.0

## 3.1.5

### Patch Changes

- Updated dependencies [2b913d6]
  - @platforma-open/milaboratories.top-antibodies.model@4.2.4
  - @platforma-open/milaboratories.top-antibodies.ui@4.2.4

## 3.1.4

### Patch Changes

- Updated dependencies [b294bfc]
  - @platforma-open/milaboratories.top-antibodies.model@4.2.3
  - @platforma-open/milaboratories.top-antibodies.ui@4.2.3

## 3.1.3

### Patch Changes

- Updated dependencies [b466a9b]
  - @platforma-open/milaboratories.top-antibodies.workflow@4.2.1

## 3.1.2

### Patch Changes

- Updated dependencies [25fc14f]
  - @platforma-open/milaboratories.top-antibodies.model@4.2.2
  - @platforma-open/milaboratories.top-antibodies.ui@4.2.2

## 3.1.1

### Patch Changes

- Updated dependencies [16db3ce]
- Updated dependencies [f17abee]
  - @platforma-open/milaboratories.top-antibodies.model@4.2.1
  - @platforma-open/milaboratories.top-antibodies.ui@4.2.1

## 3.1.0

### Minor Changes

- 8edddd1: Add dataset selector with optional filter dropdown. Replaces the plain dataset dropdown with `PlDatasetSelector`, and inner-joins the selected filter column into the clone table so it narrows every downstream stage (final clonotypes, spectratype, Kabat).

### Patch Changes

- Updated dependencies [8edddd1]
  - @platforma-open/milaboratories.top-antibodies.model@4.2.0
  - @platforma-open/milaboratories.top-antibodies.ui@4.2.0
  - @platforma-open/milaboratories.top-antibodies.workflow@4.2.0

## 3.0.10

### Patch Changes

- 73fbf24: Recognize 3d-structure-clustering linkers when populating the cluster-column dropdown. The label is now extracted from the producer block's clustering trace element for both clonotype-clustering and 3d-structure-clustering sources.

  Show the "Clone Id" axis-label column by default in the main lead-selection table (previously it was orderable but only visible from the optional-columns picker).

- Updated dependencies [73fbf24]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.5
  - @platforma-open/milaboratories.top-antibodies.ui@4.1.5

## 3.0.9

### Patch Changes

- f4fb49e: Update SDK
- Updated dependencies [f4fb49e]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.4
  - @platforma-open/milaboratories.top-antibodies.ui@4.1.4

## 3.0.8

### Patch Changes

- c1cdb27: Revert udpate
- Updated dependencies [c1cdb27]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.3
  - @platforma-open/milaboratories.top-antibodies.ui@4.1.3

## 3.0.7

### Patch Changes

- 2eff103: Update dependencies
- Updated dependencies [0b07f15]
- Updated dependencies [2eff103]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.2
  - @platforma-open/milaboratories.top-antibodies.ui@4.1.2

## 3.0.6

### Patch Changes

- Updated dependencies [6920645]
  - @platforma-open/milaboratories.top-antibodies.workflow@4.1.2

## 3.0.5

### Patch Changes

- c85f63a: SDK update
- Updated dependencies [c85f63a]
  - @platforma-open/milaboratories.top-antibodies.model@4.1.1
  - @platforma-open/milaboratories.top-antibodies.ui@4.1.1
  - @platforma-open/milaboratories.top-antibodies.workflow@4.1.1

## 3.0.4

### Patch Changes

- Updated dependencies [b812c7d]
  - @platforma-open/milaboratories.top-antibodies.workflow@4.1.0
  - @platforma-open/milaboratories.top-antibodies.model@4.1.0
  - @platforma-open/milaboratories.top-antibodies.ui@4.1.0

## 3.0.3

### Patch Changes

- 4855fff: dont show column header linker postfix and update sdk
- Updated dependencies [4855fff]
  - @platforma-open/milaboratories.top-antibodies.model@4.0.3
  - @platforma-open/milaboratories.top-antibodies.ui@4.0.3
  - @platforma-open/milaboratories.top-antibodies.workflow@4.0.3

## 3.0.2

### Patch Changes

- Updated dependencies [2a2533d]
- Updated dependencies [6042e4a]
- Updated dependencies [461999c]
  - @platforma-open/milaboratories.top-antibodies.workflow@4.0.2
  - @platforma-open/milaboratories.top-antibodies.model@4.0.2
  - @platforma-open/milaboratories.top-antibodies.ui@4.0.2

## 3.0.1

### Patch Changes

- dd754ae: Accept both pre- and post-peptide-adaptation spec names from upstream blocks so projects using either version remain functional:

  - Preset filter/ranking allowlists now include `pl7.app/enrichment*` (clonotype-enrichment) and `pl7.app/developability*` (antibody-sequence-liabilities) alongside the legacy `pl7.app/vdj/`-prefixed names.
  - Diversification dropdown, cluster-axis matching, hidden cluster-mapping column, and workflow-side linker matching now recognize both `pl7.app/clusterId` and `pl7.app/vdj/clusterId` axis names (clonotype-clustering rename).
  - Cluster-size query uses a namePattern matching both `pl7.app/clustering/clusterSize` and `pl7.app/vdj/clustering/clusterSize`.

- Updated dependencies [dd754ae]
  - @platforma-open/milaboratories.top-antibodies.model@4.0.1
  - @platforma-open/milaboratories.top-antibodies.workflow@4.0.1
  - @platforma-open/milaboratories.top-antibodies.ui@4.0.1

## 3.0.0

### Major Changes

- 1c1c7c1: Support peptides

### Patch Changes

- Updated dependencies [1c1c7c1]
  - @platforma-open/milaboratories.top-antibodies.workflow@4.0.0
  - @platforma-open/milaboratories.top-antibodies.model@4.0.0
  - @platforma-open/milaboratories.top-antibodies.ui@4.0.0

## 2.2.0

### Minor Changes

- 2963224: Show table with partial data

### Patch Changes

- Updated dependencies [2963224]
  - @platforma-open/milaboratories.top-antibodies.model@3.2.0
  - @platforma-open/milaboratories.top-antibodies.ui@3.0.7

## 2.1.10

### Patch Changes

- Updated dependencies [9faee69]
  - @platforma-open/milaboratories.top-antibodies.model@3.1.1
  - @platforma-open/milaboratories.top-antibodies.ui@3.0.6

## 2.1.9

### Patch Changes

- Updated dependencies [23ba36d]
  - @platforma-open/milaboratories.top-antibodies.model@3.1.0
  - @platforma-open/milaboratories.top-antibodies.ui@3.0.5

## 2.1.8

### Patch Changes

- 3e9c9ef: bump sdk for fix table query
- Updated dependencies [3e9c9ef]
  - @platforma-open/milaboratories.top-antibodies.model@3.0.3
  - @platforma-open/milaboratories.top-antibodies.ui@3.0.4
  - @platforma-open/milaboratories.top-antibodies.workflow@3.0.1

## 2.1.7

### Patch Changes

- Updated dependencies [8fcb373]
  - @platforma-open/milaboratories.top-antibodies.model@3.0.2
  - @platforma-open/milaboratories.top-antibodies.ui@3.0.3

## 2.1.6

### Patch Changes

- Updated dependencies [d6674b7]
  - @platforma-open/milaboratories.top-antibodies.ui@3.0.2

## 2.1.5

### Patch Changes

- Updated dependencies [3229116]
  - @platforma-open/milaboratories.top-antibodies.model@3.0.1
  - @platforma-open/milaboratories.top-antibodies.ui@3.0.1

## 2.1.4

### Patch Changes

- Updated dependencies [c2c2b06]
  - @platforma-open/milaboratories.top-antibodies.workflow@3.0.0
  - @platforma-open/milaboratories.top-antibodies.model@3.0.0
  - @platforma-open/milaboratories.top-antibodies.ui@3.0.0

## 2.1.3

### Patch Changes

- 199e95d: Updated dependencies
- Updated dependencies [199e95d]
  - @platforma-open/milaboratories.top-antibodies.model@2.2.1
  - @platforma-open/milaboratories.top-antibodies.ui@2.2.1
  - @platforma-open/milaboratories.top-antibodies.workflow@2.2.2

## 2.1.2

### Patch Changes

- @platforma-open/milaboratories.top-antibodies.workflow@2.2.1

## 2.1.1

### Patch Changes

- 29bb936: Remove console.error calls from model code (console unavailable in model sandbox)

## 2.1.0

### Minor Changes

- f54202c: Add isNA/isNotNA filter types for lead selection filters

  Columns with discrete allowed values (like Structural Liabilities with None/Low/Medium/High) previously only offered "Is one of" / "Is not one of" filter types, making it impossible to filter by empty/NA values. Now all column types (numeric, string, and discrete) include "Is empty (NA)" and "Is not empty (NA)" filter options.

### Patch Changes

- Updated dependencies [f54202c]
  - @platforma-open/milaboratories.top-antibodies.model@2.2.0
  - @platforma-open/milaboratories.top-antibodies.ui@2.2.0
  - @platforma-open/milaboratories.top-antibodies.workflow@2.2.0

## 2.0.10

### Patch Changes

- Updated dependencies [5ba7988]
  - @platforma-open/milaboratories.top-antibodies.ui@2.1.3

## 2.0.9

### Patch Changes

- Updated dependencies [fac7dd3]
  - @platforma-open/milaboratories.top-antibodies.ui@2.1.2

## 2.0.8

### Patch Changes

- Updated dependencies [d80f198]
  - @platforma-open/milaboratories.top-antibodies.model@2.1.1
  - @platforma-open/milaboratories.top-antibodies.ui@2.1.1

## 2.0.7

### Patch Changes

- Updated dependencies [84a7fe5]
  - @platforma-open/milaboratories.top-antibodies.workflow@2.1.0
  - @platforma-open/milaboratories.top-antibodies.model@2.1.0
  - @platforma-open/milaboratories.top-antibodies.ui@2.1.0

## 2.0.6

### Patch Changes

- Updated dependencies [1e872e3]
  - @platforma-open/milaboratories.top-antibodies.model@2.0.4
  - @platforma-open/milaboratories.top-antibodies.ui@2.0.6

## 2.0.5

### Patch Changes

- Updated dependencies [140ce30]
  - @platforma-open/milaboratories.top-antibodies.workflow@2.0.1
  - @platforma-open/milaboratories.top-antibodies.ui@2.0.5

## 2.0.4

### Patch Changes

- Updated dependencies [f5800e7]
  - @platforma-open/milaboratories.top-antibodies.model@2.0.3
  - @platforma-open/milaboratories.top-antibodies.ui@2.0.4

## 2.0.3

### Patch Changes

- Updated dependencies [1cca83c]
  - @platforma-open/milaboratories.top-antibodies.ui@2.0.3

## 2.0.2

### Patch Changes

- Updated dependencies [592b8dd]
  - @platforma-open/milaboratories.top-antibodies.model@2.0.2
  - @platforma-open/milaboratories.top-antibodies.ui@2.0.2

## 2.0.1

### Patch Changes

- Updated dependencies [60a81eb]
  - @platforma-open/milaboratories.top-antibodies.model@2.0.1
  - @platforma-open/milaboratories.top-antibodies.ui@2.0.1

## 2.0.0

### Major Changes

- 590699a: Introduce diverisified ranking, in-vivo score estimation and workflow presets

### Patch Changes

- Updated dependencies [590699a]
  - @platforma-open/milaboratories.top-antibodies.workflow@2.0.0
  - @platforma-open/milaboratories.top-antibodies.model@2.0.0
  - @platforma-open/milaboratories.top-antibodies.ui@2.0.0

## 1.4.21

### Patch Changes

- Updated dependencies [f1d0c04]
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.15

## 1.4.20

### Patch Changes

- Updated dependencies [c112c60]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.11
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.14

## 1.4.19

### Patch Changes

- Updated dependencies [7db9d6c]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.10
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.13

## 1.4.18

### Patch Changes

- Updated dependencies [65cbdd5]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.17.6
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.12

## 1.4.17

### Patch Changes

- Updated dependencies [ff606b5]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.17.5
  - @platforma-open/milaboratories.top-antibodies.model@1.15.9
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.11

## 1.4.16

### Patch Changes

- Updated dependencies [748d512]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.8
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.10

## 1.4.15

### Patch Changes

- Updated dependencies [a197d00]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.7
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.9

## 1.4.14

### Patch Changes

- 821ebc8: SDK Update

## 1.4.13

### Patch Changes

- Updated dependencies [605fdf0]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.17.4

## 1.4.12

### Patch Changes

- Updated dependencies [535be8f]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.17.3

## 1.4.11

### Patch Changes

- 9acdab2: Update sdk

## 1.4.10

### Patch Changes

- Updated dependencies [dda8ecc]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.6
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.8

## 1.4.9

### Patch Changes

- 1de2f1b: Update SDK

## 1.4.8

### Patch Changes

- Updated dependencies [9cb3d0b]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.5
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.7

## 1.4.7

### Patch Changes

- Updated dependencies [2812db7]
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.6

## 1.4.6

### Patch Changes

- Updated dependencies [6a912d1]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.4
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.5

## 1.4.5

### Patch Changes

- accb214: correct table headers
- Updated dependencies [accb214]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.3
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.4

## 1.4.4

### Patch Changes

- @platforma-open/milaboratories.top-antibodies.workflow@1.17.2

## 1.4.3

### Patch Changes

- Updated dependencies [1ec3ac8]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.2
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.3

## 1.4.2

### Patch Changes

- Updated dependencies [5ab7052]
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.2

## 1.4.1

### Patch Changes

- 0b57c1b: Show only specific columns be default: Clone, Cluster Id, AA sequence and filter/rank columns
- Updated dependencies [0b57c1b]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.17.1
  - @platforma-open/milaboratories.top-antibodies.model@1.15.1
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.1

## 1.4.0

### Minor Changes

- b201aaf: Improve cluster ranking, improve performance

### Patch Changes

- Updated dependencies [b201aaf]
  - @platforma-open/milaboratories.top-antibodies.model@1.15.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.13.0
  - @platforma-open/milaboratories.top-antibodies.workflow@1.17.0

## 1.3.2

### Patch Changes

- Updated dependencies [4ecbe6b]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.16.0
  - @platforma-open/milaboratories.top-antibodies.model@1.14.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.12.0

## 1.3.1

### Patch Changes

- Updated dependencies [5619236]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.15.1

## 1.3.0

### Minor Changes

- 00143a9: multiple clustering blocks fix, columns names fix, dependencies updates

### Patch Changes

- Updated dependencies [00143a9]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.15.0
  - @platforma-open/milaboratories.top-antibodies.model@1.13.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.11.0

## 1.2.2

### Patch Changes

- Updated dependencies [10883fc]
  - @platforma-open/milaboratories.top-antibodies.ui@1.10.2

## 1.2.1

### Patch Changes

- Updated dependencies [b99b7ba]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.14.1
  - @platforma-open/milaboratories.top-antibodies.ui@1.10.1

## 1.2.0

### Minor Changes

- 532b9ed: Block performance optimization

### Patch Changes

- Updated dependencies [532b9ed]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.14.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.10.0

## 1.1.50

### Patch Changes

- Updated dependencies [e17b19a]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.13.2

## 1.1.49

### Patch Changes

- 736ecfe: Block metadata updated

## 1.1.48

### Patch Changes

- Updated dependencies [89154a2]
  - @platforma-open/milaboratories.top-antibodies.ui@1.9.3

## 1.1.47

### Patch Changes

- Updated dependencies [9245274]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.13.1
  - @platforma-open/milaboratories.top-antibodies.ui@1.9.2

## 1.1.46

### Patch Changes

- efc3524: Update SDK

## 1.1.45

### Patch Changes

- 5d368f6: Update SDK

## 1.1.44

### Patch Changes

- Updated dependencies [3825a42]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.13.0
  - @platforma-open/milaboratories.top-antibodies.model@1.12.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.9.1

## 1.1.43

### Patch Changes

- Updated dependencies [ccc8076]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.12.0
  - @platforma-open/milaboratories.top-antibodies.model@1.11.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.9.0

## 1.1.42

### Patch Changes

- Updated dependencies [44895be]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.11.3
  - @platforma-open/milaboratories.top-antibodies.model@1.10.3
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.11

## 1.1.41

### Patch Changes

- Updated dependencies [d8318f4]
- Updated dependencies [65e8749]
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.10
  - @platforma-open/milaboratories.top-antibodies.workflow@1.11.2
  - @platforma-open/milaboratories.top-antibodies.model@1.10.2

## 1.1.40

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
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.9
  - @platforma-open/milaboratories.top-antibodies.workflow@1.11.1

## 1.1.39

### Patch Changes

- Updated dependencies [67443d9]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.11.0
  - @platforma-open/milaboratories.top-antibodies.model@1.10.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.8

## 1.1.38

### Patch Changes

- Updated dependencies [b9198fe]
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.7

## 1.1.37

### Patch Changes

- technical release
- Updated dependencies
  - @platforma-open/milaboratories.top-antibodies.model@1.9.4
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.6
  - @platforma-open/milaboratories.top-antibodies.workflow@1.10.5

## 1.1.36

### Patch Changes

- aba57f2: update dependencies
- Updated dependencies [020a5b4]
  - @platforma-open/milaboratories.top-antibodies.model@1.9.3
  - @platforma-open/milaboratories.top-antibodies.workflow@1.10.4
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.5

## 1.1.35

### Patch Changes

- Updated dependencies [2e6e7c9]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.10.3
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.4

## 1.1.34

### Patch Changes

- 22b01ef: Updated SDK to support polars.
- Updated dependencies [22b01ef]
  - @platforma-open/milaboratories.top-antibodies.model@1.9.2
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.3
  - @platforma-open/milaboratories.top-antibodies.workflow@1.10.2

## 1.1.33

### Patch Changes

- Updated dependencies [878a86a]
  - @platforma-open/milaboratories.top-antibodies.model@1.9.1
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.2

## 1.1.32

### Patch Changes

- @platforma-open/milaboratories.top-antibodies.workflow@1.10.1

## 1.1.31

### Patch Changes

- Updated dependencies [10e479d]
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.1

## 1.1.30

### Patch Changes

- Updated dependencies [c282203]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.10.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.8.0

## 1.1.29

### Patch Changes

- Updated dependencies [b499ab2]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.9.0
  - @platforma-open/milaboratories.top-antibodies.model@1.9.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.7.1

## 1.1.28

### Patch Changes

- Updated dependencies [f25cad6]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.8.2

## 1.1.27

### Patch Changes

- Updated dependencies [7397001]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.8.1

## 1.1.26

### Patch Changes

- Updated dependencies [a435169]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.8.0
  - @platforma-open/milaboratories.top-antibodies.model@1.8.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.7.0

## 1.1.25

### Patch Changes

- Updated dependencies [456ba67]
  - @platforma-open/milaboratories.top-antibodies.model@1.7.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.6.0

## 1.1.24

### Patch Changes

- Updated dependencies [28648b0]
  - @platforma-open/milaboratories.top-antibodies.ui@1.5.1

## 1.1.23

### Patch Changes

- Updated dependencies [792dea6]
- Updated dependencies [f0a7b9b]
  - @platforma-open/milaboratories.top-antibodies.model@1.6.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.5.0

## 1.1.22

### Patch Changes

- b55ada4: SDK version bump

## 1.1.21

### Patch Changes

- Updated dependencies [3e10e03]
  - @platforma-open/milaboratories.top-antibodies.ui@1.4.3

## 1.1.20

### Patch Changes

- Updated dependencies [5877b1b]
  - @platforma-open/milaboratories.top-antibodies.ui@1.4.2

## 1.1.19

### Patch Changes

- Updated dependencies [44c4b32]
  - @platforma-open/milaboratories.top-antibodies.model@1.5.1
  - @platforma-open/milaboratories.top-antibodies.ui@1.4.1

## 1.1.18

### Patch Changes

- Updated dependencies [4b1a662]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.7.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.4.0

## 1.1.17

### Patch Changes

- Updated dependencies [d32234f]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.6.0

## 1.1.16

### Patch Changes

- 65deb90: chore: fix version

## 1.1.15

### Patch Changes

- bdff062: chore: revert for MSA

## 1.1.14

### Patch Changes

- Updated dependencies [bf454d4]
- Updated dependencies [4990fd8]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.5.0
  - @platforma-open/milaboratories.top-antibodies.model@1.5.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.3.0

## 1.1.13

### Patch Changes

- Updated dependencies [b603873]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.4.0

## 1.1.12

### Patch Changes

- de50580: Update SDK

## 1.1.11

### Patch Changes

- Updated dependencies [b280c5c]
  - @platforma-open/milaboratories.top-antibodies.ui@1.2.4
  - @platforma-open/milaboratories.top-antibodies.workflow@1.3.1

## 1.1.10

### Patch Changes

- Updated dependencies [43ca870]
  - @platforma-open/milaboratories.top-antibodies.ui@1.2.3

## 1.1.9

### Patch Changes

- Updated dependencies [b1e9b63]
  - @platforma-open/milaboratories.top-antibodies.ui@1.2.2

## 1.1.8

### Patch Changes

- Updated dependencies [2e24f7a]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.3.0
  - @platforma-open/milaboratories.top-antibodies.model@1.4.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.2.1

## 1.1.7

### Patch Changes

- @platforma-open/milaboratories.top-antibodies.workflow@1.2.1

## 1.1.6

### Patch Changes

- Updated dependencies [5ee90ac]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.2.0
  - @platforma-open/milaboratories.top-antibodies.model@1.3.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.2.0

## 1.1.5

### Patch Changes

- Updated dependencies [a378bfd]
  - @platforma-open/milaboratories.top-antibodies.ui@1.1.5

## 1.1.4

### Patch Changes

- Updated dependencies [4a3f480]
  - @platforma-open/milaboratories.top-antibodies.ui@1.1.4

## 1.1.3

### Patch Changes

- Updated dependencies [4319244]
  - @platforma-open/milaboratories.top-antibodies.ui@1.1.3

## 1.1.2

### Patch Changes

- Updated dependencies [339a780]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.1.1
  - @platforma-open/milaboratories.top-antibodies.model@1.2.1
  - @platforma-open/milaboratories.top-antibodies.ui@1.1.2

## 1.1.1

### Patch Changes

- Updated dependencies [1990e84]
  - @platforma-open/milaboratories.top-antibodies.model@1.2.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.1.1

## 1.1.0

### Minor Changes

- 208de2a: First version

### Patch Changes

- Updated dependencies [208de2a]
  - @platforma-open/milaboratories.top-antibodies.workflow@1.1.0
  - @platforma-open/milaboratories.top-antibodies.model@1.1.0
  - @platforma-open/milaboratories.top-antibodies.ui@1.1.0
