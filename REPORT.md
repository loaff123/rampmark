# From color changes to shared opacity

## Use case and assumptions

Designers need to check the region behind the letters. [W3C G18](https://www.w3.org/WAI/WCAG22/Techniques/general/G18) discusses variable backgrounds and shading. [FocusContrast](https://focuscontrast.com/gradient-contrast-checker/) describes a 101-position scan. Rampmark uses a reproducible implementation of uniform sampling as a baseline. No external app was benchmarked. The design hypothesis is that explicit failure intervals and a shared backing are useful in design review. No user study was conducted.

The model uses the gradient axis from [CSS Images](https://www.w3.org/TR/css-images-3/#linear-gradients), with the interpolation space explicitly set to sRGB. For opaque stops, interpolate the encoded channels, blend a uniform black or white backing and round once to integer codes, with ties up. Background uncertainty is a clipped integer cube of radius 0–2. Foreground is fixed. Use [WCAG relative luminance](https://www.w3.org/TR/WCAG22/#dfn-relative-luminance) and the contrast ratio (lighter + 0.05)/(darker + 0.05). Compare before formatting.

## Why the search works

**Position.** engine.mjs represents each blended stop channel in thousandths of a code. Between values u and v, each crossing occurs at a local fraction |1000k + 500 − u| / |v − u|. Numerators and denominators are at most 255000. Sorting by integer cross-products stays within binary64's exact integer range. Coincident events are grouped. The sweep emits the point with all tied channels rounded up, then updates decreasing channels for the next open interval. This matters when channels move in opposite directions. Constant channels need no events. Stop and label boundaries are included. Event positions are output as doubles. Distinct fractions are at least 1/255000² apart within a segment of width at least one, above coordinate rounding at this scale.

Contrast stays constant on each open cell. If all allowed backgrounds are darker than the ink, only the brightest corner needs evaluation. The opposite case uses the darkest corner. When the cube straddles the foreground luminance, check every code in the cube, at most 125. Merge consecutive failing sets only when their union includes the joining point. The trace is for navigation. Its minimum-width shading exaggerates very narrow failures. Numeric spans and endpoint flags are authoritative.

**Opacity.** For fixed position, all channels and both extreme luminances move monotonically with opacity toward the backing. A connected passing label must stay entirely on one side of the foreground. Each adjacent base color differs by at most one code per channel, including exact events. The largest one-code luminance change is below 0.009, since the sRGB linearization derivative is bounded by 2.4/1.055 and the weights sum to one. Both qualifying luminance regions for ink luminance L and target R are separated by (R − 1/R)(L + 0.05), at least 0.133 for R ≥ 3. Neither consecutive base states nor a connected uncertainty cube can jump this gap. For each label and tone, binary search for the last passing opacity on the starting side and the first on the destination side. These define up to two runs, with −1 and 1001 as empty-side sentinels. Intersect the allowed levels across labels. Select the least opacity, preferring black on ties. A white backing for the split case passes at 0–17.4% and 82.9–100%. Searching for a single global pass transition would be wrong.

At most 765 events per stop pair are sorted for each walk. Each label takes at most 40 decision walks across two tones, plus the original and proposed audits. Decisions can stop on a failing cell. The CLI and app share the engine. No external service processes input. Rendering and local downloads live in app.mjs.

## Tests and counterexamples

- [Independent reference](oracle.json) uses Python fractions, midpoint and point evaluation, independent channel perturbation enumeration and exhaustive searches for eight small inputs. 360 cases, 484 labels, 16,016 tone/opacity combinations, position and ratio tolerance 1e−10, exact endpoint flags and runs. Seven deliberately damaged outputs rejected. An additional 200,200 integer positions checked against direct interpolation. White over #358094 gives 4.499997704… and fails 4.5 even though a five-decimal display could hide the difference.
- [Paired results](comparison.json) use identical inputs, thresholds, perturbations and a five-second cap per method. All 224 have independent reference checks. The budgets cover audit only. Sampling also gets a second trial with a probe per contiguous base color run (at least two), using the sweep's count for free. This equalizes nominal coverage counts, not operations. [Recorded wall times](benchmark.json) were 106.5 ms for the sweep, 18.0 ms for 101 probes and 90.6 ms for the second trial. These single runs are not throughput estimates. The sweep was slower.
- [Stress test](timing.json) solved 12 stops and six full-width labels in 45.1 ms with 60,768 KiB peak process RSS, including preceding tests. Times exclude export and UI work.

| Input group | Cases | Failing | Missed at 101 | Missed at run count |
| --- | ---: | ---: | ---: | ---: |
| Random four-stop | 128 | 118 | 0 | 0 |
| Constructed bright slivers | 80 | 80 | 44 | 0 |
| Isolated ties off the sample grid | 10 | 10 | 10 | 10 |
| First label of each example | 6 | 4 | 1 | 0 |

The adversarial sets expose mechanisms. They do not estimate the prevalence of failures. The random group showed no classification improvement. Input generation and full miss IDs are retained in tests/compare.mjs and comparison.json.

## What a browser actually drew

[Chromium measurements](render.json) use lossless screenshots of 13-pixel-high strips at 375 and 1280 CSS pixels, device scale 1. Decode each center row, project pixel centers onto the gradient axis, compare channel codes and recompute contrast using the specified solid ink. This measures backgrounds, not rendered text. Ten of 32 rows included deviations beyond the selected tolerance. The largest observed channel error was two codes.

- Sliver's original heading failed at three and nine pixels respectively. With the 41.5% black backing both labels passed both widths. The weakest measured heading ratios were 5.24610 and 4.84431.
- Tie's nominal 0.1% backing passed the zero-tolerance model yet failed at 140 and 480 pixels. Allowing two codes required 1.7% black and passed both widths. The two-code repaired rows for Sliver, Spectrum and Tie stayed inside the allowance. This finite test cannot bound every browser.
- The [published panel palette](NOTICE.md) gave measured minima of 13.27009 and 8.36787 at both widths. Its full-span coverage is deliberately conservative.

The browser suite tests the project subpath at 1280×940 and 390×844 with keyboard, touch emulation, bilingual labels, chart navigation, download replay, invalid inputs, reload, network and console checks and automated axe A/AA rules. The tests do not cover physical phones, assistive technology, other engines, arbitrary CSS, transparency in stops, gradients behind images or the actual geometry of user text.
