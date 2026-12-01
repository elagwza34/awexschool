# Control acceptance

The navigation registry has a regression test for group order, route uniqueness and Owner-only visibility. Existing server actions remain the entry points for academic and financial mutations. Authenticated acceptance of new filters, detail links, sidebar interaction, persistence and all mutations remains pending.

## Authenticated candidate smoke test

A local production-mode build of 07eabc1 used dedicated Owner and Admin fixtures. Chromium opened 19 Owner destinations and 16 Admin destinations and found a visible page heading on all 35 loads. Both roles verified the mobile sidebar toggle, RTL and no document overflow on the administration overview at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 pixels. The authenticated search form and no-match feedback worked for both roles. Admin was redirected away from Owner settings. Both fixtures were disabled and their Auth bans verified. The test used in-memory browser sessions and GET-only browser navigation after login. Positive search matches, individual record persistence and the remaining CRUD paths require further acceptance.
