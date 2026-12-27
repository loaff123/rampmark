# Acceptance gates

- Audit real published gradients offline and provide a reproducible negative example against 101 evenly spaced probes. Show failure spans, endpoint inclusion, worst color and least common backing opacity or infeasibility. Reject unknown input fields and inconsistent reports.
- Check at least 120 independent rational cases to 1e-9 in position and ratio, including isolated ties. Match exhaustive 1,001-level scans for each tone on at least eight small designs. Reject five deliberate corruptions. Check at least 100 paired cases under a common five-second CPU budget per method on a single Node process. Report actual times and failures.
- Solve 12 stops and six overlapping labels in under five seconds on one Linux CPU process, peak RSS below 384 MiB. Check each issue can be located and all exports recomputed.
- Rebuild in a fresh directory. Verify desktop and mobile Chromium interaction, keyboard and touch, both languages, static subpath refresh, accessible output, console, request list, exported files, measured render versus model. Report rounding disagreements. No claim of WCAG conformance.
