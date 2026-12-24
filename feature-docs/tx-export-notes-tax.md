# Add transaction notes with tax CSV export

## Summary

- Add private, wallet-scoped transaction notes and tax categories (`None`, `Income`, `Expense`, `Masternode Reward`, `Transfer`, `Gift`, `Mining`, `Trading`) editable on both Core and Platform transaction detail pages.
- Display saved tax category badges and note previews on transaction list cards.
- Add tax category filtering and note search to the Transactions page.
- Add an Export modal supporting Standard CSV and Tax CSV formats across Core, Platform, and Shielded layers, with date range presets, custom date range bounds, layer toggles, row count preview, formula-injection protection, and RFC 4180 escaping.
- Wire `File > Export Transactions (CSV)…` to open the export modal directly.

## Screenshots

- ![Transaction detail with note and tax category (Dark)](./screenshots/tx-export-notes-tax/tx-notes-detail-dark.png)
- ![Transaction detail with note and tax category (Light)](./screenshots/tx-export-notes-tax/tx-notes-detail-light.png)
- ![Export transactions modal (Dark)](./screenshots/tx-export-notes-tax/tx-export-modal-dark.png)
- ![Export transactions modal (Light)](./screenshots/tx-export-notes-tax/tx-export-modal-light.png)
