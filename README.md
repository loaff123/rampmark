# Rampmark

[Try Rampmark · 在线体验](https://loaff123.github.io/rampmark/)

A white heading on the Sliver gradient scores **5.33625∶1** at the weakest of 101 evenly spaced checks. Between those checks it drops to **1.65033∶1**. Rampmark finds that interval, shows it under a 50× magnifier and computes the least opaque black or white backing that works for all your labels.

The audit follows every 8-bit background transition in a specified sRGB model, including isolated rounding ties. It reports open and closed failure boundaries, a worst-case color and every usable backing range in steps of 0.1%. The interactive tool and command line work offline.

## Quick start

With Node.js 22.12 or later, run `node cli.mjs`. No install or network needed.

```text
Heading 1.65033 FAIL at 47.39812% #4CDFCB → 4.53631
Caption 6.40037 FAIL at 95.96575% #9E2561 → 11.22067
Minimum black 41.5%
Opacity per mille {"black":[[415,1000]],"white":[]}
```

For a published design, use `node cli.mjs --demo bragg`. This checks the [Bragg Window panel](NOTICE.md) and its legend conservatively across the whole gradient. Their minimum ratios are 13.27009 and 8.36787. The original passes both 4.5 targets.

```sh
node cli.mjs --json sliver > report.json
node cli.mjs --verify report.json
node cli.mjs --csv spectrum
node cli.mjs --css sliver > backing.css
mkdir -p preview
sh tests/static.sh preview/rampmark
python3 -m http.server 3107 --bind 127.0.0.1 --directory preview
```

Open [the local lab](http://127.0.0.1:3107/rampmark/). The build target must be fresh. Select a label, click a failing interval or use **Find minimum**. Move the position slider with the arrow keys. **Preview overlay** switches between the original and the proposed backing. The plot follows the gradient axis regardless of the CSS angle. Change swatches directly or edit the JSON. Switching examples or refreshing discards edits. Exported reports include the input.

Other cases include **clash** (no common backing), **tie** (one failing point) and **split** (two disjoint white opacity ranges). Use **Recalculate at ±2 codes** on tie. A browser can dither the colors even when the model predicts a pass.

## Check your design

Save this as design.json, then run `node cli.mjs --demo design.json`, or paste into the web editor.

```json
{
  "angle": 90,
  "stops": [[0,"#000000"],[1000,"#FFFFFF"]],
  "labels": [{"name":"Heading","ink":"#FFFFFF","start":0,"end":1000,"target":4.5}],
  "tolerance": 0
}
```

This yields black 53.6%. A 53.5% backing leaves the brightest endpoint at code 119. The next step gives 118.

- Use 2–16 opaque #RRGGBB stops, strictly increasing integer positions from 0 to 1000. Optional angle is 0–360 integer CSS degrees, default 90. Only straight, nonrepeating, piecewise linear gradients in encoded sRGB are supported.
- Specify 1–8 fixed opaque text colors. Unique names start with a letter or digit, followed by up to 39 letters, digits, spaces, underscores, dots or hyphens. Label spans are closed and may overlap. Project the complete text footprint onto the gradient axis, covering possible responsive layouts. Use 0 to 1000 when uncertain.
- Target ratios are 3, 4.5 or 7. Choose the applicable threshold for the font and context. A position of 474 means 47.4%. Tolerance 0, 1 or 2 permits independent deviations of that many integer codes per background channel after rounding. A larger tolerance can increase the backing opacity.
- The JSON contains input, before/after audits, ranges, a recommendation and CSS. Each failed span is [start, end, includeStart, includeEnd]. CSV repeats the label minimum on each failure row and leaves interval fields empty for passes. Replaying a report checks consistency to 1e−10, not authorship. CLI limits are 200,000 input bytes and 16 MB per report.
- The CSS sets only the background on .rampmark. Keep the assumed inks and spans. Overlays are evaluated before one final round to 8-bit channels. Actual compositing, dithering, color management, browser support, font rendering and layout can differ. **Check real rendering before deployment.** This cannot certify WCAG compliance.

## Verification

```sh
sh tests/run.sh
# Independent rational reference and browser suite
python3 -m venv .venv
npm ci --ignore-scripts --no-audit --no-fund
FULL=1 PYTHON=.venv/bin/python BROWSER_TESTS=1 CHROMIUM=/usr/bin/chromium sh tests/run.sh
# Optional network check for source color changes
sh tests/palette.sh
```

Recorded on Linux x64, Node 24.22.3, Python 3.12.14 standard library and Chromium 156.0.8078.79. Set CHROMIUM to your binary. Reference summaries use the recorded numeric environment. See the [report](REPORT.md), [acceptance gates](ACCEPTANCE.md), [MIT license](LICENSE) and [notices](NOTICE.md).

## 简体中文

默认案例中，白字均匀采样 101 点的最低对比度为 5.33625∶1，但窄亮带内实际模型最低值只有 1.65033∶1。Rampmark 逐段检查 8 位 sRGB 颜色跳变，保留边界和单点失效，并按 0.1% 步长求出多段文字都能通过的黑色或白色遮罩。默认案例需要 41.5% 不透明度的黑色遮罩。

运行 `node cli.mjs` 即可离线复现。真实配色案例用 `node cli.mjs --demo bragg`。按上面的静态服务命令启动网页后，切换简体中文，选择文字，点击失败区间或“定位最低点”，观察 50 倍局部放大图，勾选“预览遮罩”。替换色块或粘贴上方 JSON 即可检查自己的设计。刷新或切换案例前请先导出。

位置用千分数，0 和 1000 表示渐变轴两端。2 至 16 个不透明色标须严格递增。提供 1 至 8 个唯一名称、文字色、含端点的位置范围和目标比值。覆盖可能出现文字的所有位置，不确定时检查整条轴。目标选 3、4.5 或 7。容差 0、1、2 表示背景每个通道独立偏移的整数色阶。JSON 可重算，CSV 记录失败区间，CSS 只设置背景。无共同方案时不导出 CSS。

模型先在编码 sRGB 中插值和叠加，再统一四舍五入。浏览器抖动、色彩管理和排版可能改变结果。单点案例的零容差修复在 Chromium 中仍有失败像素。请使用两色阶容差重新计算，并在目标设备复核。工具不能认证整页符合 WCAG。

基础测试用 `sh tests/run.sh`，独立有理数对照和浏览器测试命令见上文。详见[技术报告](REPORT.md)和[数据及许可](NOTICE.md)。
