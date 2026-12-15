---
"@platforma-open/milaboratories.top-antibodies.model": patch
"@platforma-open/milaboratories.top-antibodies": patch
---

Keep per-sample columns out of the result table, as the filter and ranking options already did, and stop column discovery from walking through linkers that carry the sample axis. In single-cell data the cell linker made the table repeat every clonotype once per cell for each column reached through it, which multiplied rows and could exhaust memory.
