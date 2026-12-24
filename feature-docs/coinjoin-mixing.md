# Add native CoinJoin mixing support

## Summary
- Add a dedicated CoinJoin page in the sidebar and Go menu with opt-in setup, live mixing progress, balance breakdown, target/rounds controls, and active sessions list.
- Support native CoinJoin queue discovery, session status updates, exact weighted progress tracking, and per-wallet mixing settings under Settings.
- Keep CoinJoin disabled by default and require P2P connection mode, a minimum spendable balance of 0.00140001 DASH, and wallet password confirmation to start mixing.
- Add a Move Mixed Funds modal and a Mixed coins only toggle in Send with leftover-as-fee and 10+ input privacy warnings.

## Screenshots
- ![CoinJoin setup dark](./screenshots/coinjoin-mixing/coinjoin-setup-dark.png)
- ![CoinJoin setup light](./screenshots/coinjoin-mixing/coinjoin-setup-light.png)
- ![CoinJoin active dark](./screenshots/coinjoin-mixing/coinjoin-active-dark.png)
- ![CoinJoin active light](./screenshots/coinjoin-mixing/coinjoin-active-light.png)
