# Add WalletConnect v2 pairing

## Summary

- Adds a WalletConnect v2 page in the sidebar and Tools menu for pairing dApps by URI or QR code.
- Adds opt-in setup for enabling the relay and saving a Reown Project ID (or reading it from the environment).
- Validates incoming session proposals against the active network, displays domain verification warnings, and lets users select which identities to expose.
- Supports `dashevo_getIdentities` for public identity info and routes `dashevo_appConnect` requests into the App Connect approval dialog while rejecting unsupported signing methods.
- Stores encrypted active sessions per wallet and automatically disconnects peers when locking, switching, or deleting a wallet.

## Screenshots

- ![WalletConnect setup (Dark)](./screenshots/walletconnect-v2/walletconnect-setup-dark.png)
- ![WalletConnect setup (Light)](./screenshots/walletconnect-v2/walletconnect-setup-light.png)
- ![WalletConnect sessions (Dark)](./screenshots/walletconnect-v2/walletconnect-sessions-dark.png)
- ![WalletConnect sessions (Light)](./screenshots/walletconnect-v2/walletconnect-sessions-light.png)
- ![WalletConnect proposal modal (Dark)](./screenshots/walletconnect-v2/walletconnect-proposal-dark.png)
- ![WalletConnect proposal modal (Light)](./screenshots/walletconnect-v2/walletconnect-proposal-light.png)
