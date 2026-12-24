# Add payment URI support to Send

## Summary

- Parse pasted, dropped, deep-linked (`dash:` / `pay:`), and menu-opened (`File > Open URI…`, `CmdOrCtrl+O`) payment URIs to prefill recipient, amount, and read-only label, message, or shielded memo details.
- Add a QR code scanner to Send with upload/paste/drag-and-drop image decoding, screen region capture, and live camera scanning with graceful empty/permission states.
- Add BIP-70/BIP-72 payment request review and payment flow fetched over HTTPS in the main process with certificate verification, expiry countdown, full output addresses, duplicate-payment protection, and merchant acknowledgement status.
- Polish multi-recipient sending with duplicate-recipient warnings and confirmation before sending, a one-click `Clear All` action when multiple recipients are present, and a quick `+ Add Recipient` trigger in the Send header.

## Screenshots

### BIP-21 Prefilled Send
![BIP-21 prefilled Send (dark)](./screenshots/send-uri-qr-bip70/send-bip21-prefilled-dark.png)
![BIP-21 prefilled Send (light)](./screenshots/send-uri-qr-bip70/send-bip21-prefilled-light.png)

### QR Scanner
![QR scanner (dark)](./screenshots/send-uri-qr-bip70/send-qr-scanner-dark.png)
![QR scanner (light)](./screenshots/send-uri-qr-bip70/send-qr-scanner-light.png)

### BIP-70 Payment Request
![BIP-70 payment request (dark)](./screenshots/send-uri-qr-bip70/send-bip70-request-dark.png)
![BIP-70 payment request (light)](./screenshots/send-uri-qr-bip70/send-bip70-request-light.png)
