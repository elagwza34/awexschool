# Accessibility audit

The [runtime matrix](25_RUNTIME_EVIDENCE.md) records guest automated axe scans and responsive observations. The 18-case isolated chat run includes axe checks for the login gate at 375, 768 and 1440px in Chromium, Firefox and WebKit. The preview suite checks public skip navigation at 320px. Browser engine coverage reflects executed tests.

Raw ISO fields are a verified usability problem from source, not a WCAG conformance determination. Portal links use aria-current and visible focus classes. Validate keyboard order in horizontal navigation, dialog focus return, screen reader announcements for live updates and success/error states, meaningful labels for icon controls, chart alternatives, contrast on real data variants, reduction of motion and hit areas. Full WCAG 2.2 AA conformance remains unverified. Arabic locale and document direction do not prove natural wording or correct formatting of every value.

Fourteen guest Chromium scans at 320 and 1440px returned zero automated violations. The 18 chat tests passed across all three engines. Tests do not cover populated authenticated dialogs, tables and charts, nor do they replace manual assistive technology checks.
