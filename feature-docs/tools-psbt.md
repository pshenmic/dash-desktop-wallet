# Add PSBT operations in Tools

## Summary

- Add a PSBT tab inside Tools supporting binary `.psbt` files, drag-and-drop, Base64, and Hex input.
- Decode transactions with full unsigned TXID, outpoints, addresses, ownership roles, lock indicators, fee, fee rate, wallet outflow, and estimated size.
- Sign matching wallet and imported masternode inputs after password confirmation, combine partially signed PSBTs, finalize ready transactions, copy Base64 or raw hex, and save `.psbt` files.
- Broadcast finalized transactions with a fee-rate safety limit and session-level duplicate-broadcast protection.
- Wire File > Load PSBT… and Tools > PSBT into the application menu, plus a Create Unsigned PSBT action in Advanced Core Send that opens the generated PSBT directly in Tools.

## Screenshots

### Empty State (Dark)
![PSBT empty state dark](./screenshots/tools-psbt/tools-psbt-empty-dark.png)

### Empty State (Light)
![PSBT empty state light](./screenshots/tools-psbt/tools-psbt-empty-light.png)

### Decoded PSBT (Dark)
![PSBT decoded dark](./screenshots/tools-psbt/tools-psbt-decoded-dark.png)

### Decoded PSBT (Light)
![PSBT decoded light](./screenshots/tools-psbt/tools-psbt-decoded-light.png)
