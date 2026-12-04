---
"@platforma-open/milaboratories.top-antibodies": patch
"@platforma-open/milaboratories.top-antibodies.model": patch
"@platforma-open/milaboratories.top-antibodies.ui": patch
---

Build on SDK 1.97.0, so picking a dataset no longer fails when the project holds an experiment design. The older SDK read every result-pool export as a column, and a design has no axes.
