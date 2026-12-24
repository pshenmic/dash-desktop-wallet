# Add Tools hub with message signing

## Summary

- Add a dedicated Tools section to the sidebar and application menu to house wallet utilities.
- Allow signing arbitrary messages with any receiving, change, or owned masternode Dash address controlled by the wallet, with searchable address selection and one-click signature copying.
- Allow verifying signed messages without unlocking the wallet, with clear valid or invalid status feedback and display of the recovered signer address when verification fails.
- Support strict Dash Core message signing compatibility across mainnet and testnet, clearing stale results whenever inputs change.
- Display all Dash addresses and Base64 signatures in full without truncation across both Dark and Light themes.

## Screenshots

### Empty state (Dark)
![Tools Sign & Verify empty state (Dark)](./screenshots/tools-sign-verify/tools-sign-verify-empty-dark.png)

### Empty state (Light)
![Tools Sign & Verify empty state (Light)](./screenshots/tools-sign-verify/tools-sign-verify-empty-light.png)

### Signed and verified state (Dark)
![Tools Sign & Verify signed state (Dark)](./screenshots/tools-sign-verify/tools-sign-verify-signed-dark.png)

### Signed and verified state (Light)
![Tools Sign & Verify signed state (Light)](./screenshots/tools-sign-verify/tools-sign-verify-signed-light.png)
