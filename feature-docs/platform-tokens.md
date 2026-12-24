# Add Dash Platform tokens support

## Summary

- Adds a Tokens tab on the Identities page and a Tokens section inside each identity's details.
- Tracks watched tokens per wallet with proved balance reads and automatic cleanup when a wallet is removed.
- Lets users add a token by ID with a live preview of its name, contract, decimals, position, transferability, and history settings, and remove custom tokens from the watchlist.
- Adds a token details modal displaying full token and contract IDs, total supply, transferability, and transfer history when enabled by the token contract.
- Adds a token transfer modal with identity ID or DashPay username lookup, decimal-aware amount input with Max, optional public note, fee reserve summary, and password confirmation.

## Screenshots

### Tokens List (Dark)
![Tokens List Dark](./screenshots/platform-tokens/identities-tokens-list-dark.png)

### Tokens List (Light)
![Tokens List Light](./screenshots/platform-tokens/identities-tokens-list-light.png)

### Send Token Modal (Dark)
![Send Token Modal Dark](./screenshots/platform-tokens/identities-token-send-dark.png)

### Send Token Modal (Light)
![Send Token Modal Light](./screenshots/platform-tokens/identities-token-send-light.png)
