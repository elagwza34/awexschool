# Before and after comparison

The reproducible Chromium script is scripts/phase-02-5-audit.mjs. Run it against a built isolated preview with before or after. It records response, paint and resource timings, overflow, and screenshots before running isolated axe samples.

In the controlled Chromium sample, the secondary hero went from 1,034,770 bytes at initial load to zero. After scrolling it transferred 9,196 bytes at 320-390 pixels and 42,808 bytes in the sampled desktop viewports. The reduction for the displayed asset was 95.9-99.1%.

| Home lab measurement | Before | After |
| --- | ---: | ---: |
| Median observed FCP and LCP across eight widths | 286 ms | 282 ms |
| Largest observed layout shift | 0.0144 | 0.0144 |
| Measured JavaScript encoded bytes | 255,653 | 255,602 |
| Measured CSS encoded bytes | 22,742 | 22,814 |

The paint difference is small for this sample size. The demonstrated improvement is resource transfer. The local screenshots were inspected at mobile and desktop widths. Lighthouse 13.6.0 measured the final homepage at performance 87 and accessibility 100, with simulated LCP 1.53 s and CLS 0. Lighthouse used a separate lab run. Field INP remains unmeasured.
