# Add auto-lock security options with Discreet Mode

## Summary

- Adds configurable inactivity auto-lock timers, automatic locking on system sleep, and an unlock-once session spending limit in Settings.
- Adds optional 6-digit PIN and OS biometric quick unlock with progressive lockout protection, while keeping master password required for secret reveals.
- Never stores your master password or raw PIN on disk; quick unlock credentials are hashed or sealed with OS secure storage.
- Adds a Discreet Mode menu toggle (`Ctrl+Shift+D` / `Cmd+Shift+D`) and a launch-hidden option that masks balances, fiat equivalents, and amounts across wallet screens.

## Screenshots

### Security & Unlocking Settings (Dark / Light)

![Settings security dark](./screenshots/security-unlocking/settings-security-dark.png)
![Settings security light](./screenshots/security-unlocking/settings-security-light.png)

### Quick Unlock PIN Modal (Dark / Light)

![Security PIN modal dark](./screenshots/security-unlocking/security-pin-modal-dark.png)
![Security PIN modal light](./screenshots/security-unlocking/security-pin-modal-light.png)

### Discreet Mode Dashboard (Dark / Light)

![Discreet mode dashboard dark](./screenshots/security-unlocking/discreet-mode-dashboard-dark.png)
![Discreet mode dashboard light](./screenshots/security-unlocking/discreet-mode-dashboard-light.png)
