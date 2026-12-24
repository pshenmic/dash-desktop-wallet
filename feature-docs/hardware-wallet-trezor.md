# Add Trezor hardware wallet support

## Summary

- Adds Trezor Model One (`T1B1`) and Model T (`T2T1`) pairing, firmware validation, and watch-only account tracking (`m/44'/5'/0'` on mainnet, `m/44'/1'/0'` on testnet) without storing any seed or recovery phrase.
- Adds a **Hardware wallets** section in **Settings** showing supported models, device scan status, pairing controls, and active device details with full account fingerprint display.
- Adds an interactive Trezor prompt dialog supporting the scrambled 3×3 Model One PIN grid, optional hidden-wallet passphrase confirmation, full first-address comparison, and on-device confirmation status.
- Adds a **Verify on Trezor** action on **Receive** so hardware-wallet users can confirm receive addresses directly on the device screen.
- Routes Dash Core signing in **Send**, **Tools → PSBT**, and **Tools → Sign & Verify** through the connected Trezor device, while clearly noting that Platform, Shielded, and CoinJoin actions require a software wallet.

## Screenshots

![Hardware wallet setup — Dark](./screenshots/hardware-wallet-trezor/hardware-trezor-setup-dark.png)
![Hardware wallet setup — Light](./screenshots/hardware-wallet-trezor/hardware-trezor-setup-light.png)
![Trezor PIN and confirmation prompt — Dark](./screenshots/hardware-wallet-trezor/hardware-trezor-pin-confirm-dark.png)
![Trezor PIN and confirmation prompt — Light](./screenshots/hardware-wallet-trezor/hardware-trezor-pin-confirm-light.png)
