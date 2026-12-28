---
"@platforma-open/milaboratories.top-antibodies.model": patch
"@platforma-open/milaboratories.top-antibodies": patch
---

Bring back the columns reached through a link (clusters, lineages, VDJ integration, the nearest known antibody) in the filter and ranking options and in the result table. Since 5.1.5 none of them were found: the guard against per-sample linkers removed every linker before discovery. It now drops only the columns reached through a per-sample linker.

Stop listing every linked column under "Cluster metrics" in the "Rank by" dropdown. Columns of another dataset now sit in their own "Linked metrics" group, and "Cluster metrics" holds only columns on a cluster axis.
