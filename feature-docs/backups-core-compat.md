# Add encrypted wallet backups with Dash Core import

## Summary

- Add encrypted `.dwbackup` manual backup creation and restore inside Settings with file inspection preview, network validation, and metadata recovery.
- Add automatic backup retention controls (`Off` to `10`), recent backup listing, folder access, and failure alerts when the latest automatic backup fails.
- Add Dash Core wallet import supporting `wallet.dat` (Berkeley DB and SQLite, including encrypted wallets), `dumpwallet` text dumps, and `importdescriptors` JSON.
- Add Dash Core export modal supporting `dumpwallet` and `importdescriptors` JSON formats with checksums and an unencrypted-key caution banner.

## Screenshots

### Settings — Backups & Dash Core (Dark)
![Settings backups dark](./screenshots/backups-core-compat/settings-backups-dark.png)

### Settings — Backups & Dash Core (Light)
![Settings backups light](./screenshots/backups-core-compat/settings-backups-light.png)

### Dash Core Export Modal (Dark)
![Dash Core export modal dark](./screenshots/backups-core-compat/settings-core-export-modal-dark.png)

### Dash Core Export Modal (Light)
![Dash Core export modal light](./screenshots/backups-core-compat/settings-core-export-modal-light.png)
