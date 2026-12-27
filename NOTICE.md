# Data and licensing

The **Bragg Window** case uses the two background stops and two foreground colors from the [public stylesheet](https://loaff123.github.io/bragg-window/style.css), selectors .dark and .dark small, also recorded in [source](https://github.com/loaff123/bragg-window/blob/027a43daae4d94dd1e83972dff33e5acef5d53e6/style.css#L218-L227). It tests full-axis coverage as a conservative design assumption. No visitor data or glyph measurements are used. The other inputs are original synthetic cases, including deliberate rounding ties.

Rampmark code and documentation are MIT licensed. The static build runs without third-party libraries, fonts or services. Developer dependencies installed separately are Playwright and playwright-core (Apache-2.0), axe-core (MPL-2.0), and optional macOS fsevents (MIT). Chromium and Python are external test tools. None are redistributed in the static assets.

The [WCAG 2.2 contrast definition](https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio) supplies the metric. [G18](https://www.w3.org/WAI/WCAG22/Techniques/general/G18) describes shading behind text. The software is an aid to design review and does not certify a page.

## 数据与许可

Bragg Window 案例取自上述公开样式表的两个背景色标和两种文字颜色。按文字可能覆盖整条渐变轴的保守假设计算，未测量实际字形。其他案例是构造的测试数据。原创代码与文档采用 MIT 许可，静态页面无第三方运行依赖。工具采用 WCAG 2.2 对比度公式，不能用于认证整页合规。
