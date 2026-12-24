import { useCallback, useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { AutoLockMinutes, SecuritySettings } from '@renderer/api/types'
import { Button, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import { SettingsRow, SwitchControl } from '@renderer/components/pages/connectionSettings/SettingsControls'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import PasswordField from '@renderer/components/ui/PasswordField'
import SegmentedControl from '@renderer/components/ui/SegmentedControl'
import { toast } from '@renderer/components/ui/Toast'
import QuickPinModal from '@renderer/components/modal/QuickPinModal'
import {
  AUTO_LOCK_OPTIONS,
  SECURITY_COPY,
  SPENDING_LIMIT_OPTIONS,
  type SpendingLimitPresetId,
} from '@renderer/constants/security'
import { SETTINGS_INLINE_INPUT } from '@renderer/constants/settingsControls'
import { useAuth } from '@renderer/contexts/AuthContext'
import { useBalanceVisibility } from '@renderer/hooks/useBalanceVisibility'
import { ModalSize } from '@renderer/enums/ModalSize'
import type { QuickPinModalMode } from '@renderer/types/Security'
import { dashToDuffs, davToDash } from '@renderer/utils/balance'
import { getErrorMessage } from '@renderer/utils/error'

function resolvePreset(duffs: bigint): SpendingLimitPresetId {
  const match = SPENDING_LIMIT_OPTIONS.find((option) => option.duffs !== null && option.duffs === duffs)
  return match ? match.value : 'custom'
}

export default function SecuritySection({ walletId }: { walletId: string | null }): React.JSX.Element {
  const { refreshSecuritySettings } = useAuth()
  const { isBalanceVisible, setBalanceVisible } = useBalanceVisibility()
  const [settings, setSettings] = useState<SecuritySettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [limitMode, setLimitMode] = useState<SpendingLimitPresetId>('0')
  const [customLimitDash, setCustomLimitDash] = useState('')

  const [pinModalOpen, setPinModalOpen] = useState(false)
  const [pinModalMode, setPinModalMode] = useState<QuickPinModalMode>('setup')

  const [osEnrollOpen, setOsEnrollOpen] = useState(false)
  const [osPassword, setOsPassword] = useState('')
  const [osError, setOsError] = useState<string | null>(null)
  const [osPending, setOsPending] = useState(false)

  const loadSettings = useCallback(async () => {
    setLoading(true)
    try {
      const next = await API.getSecuritySettings(walletId)
      setSettings(next)
      const preset = resolvePreset(next.spendingLimitDuffs)
      setLimitMode(preset)
      if (preset === 'custom') {
        setCustomLimitDash(davToDash(next.spendingLimitDuffs))
      }
    } catch (error) {
      toast.error(`**Security settings failed** ${getErrorMessage(error)}`)
    } finally {
      setLoading(false)
    }
  }, [walletId])

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  const updateSettings = async (patch: Parameters<typeof API.setSecuritySettings>[0]): Promise<void> => {
    if (saving) return
    setSaving(true)
    try {
      const next = await API.setSecuritySettings(patch, walletId)
      setSettings(next)
      await refreshSecuritySettings(walletId)
    } catch (error) {
      toast.error(`**Could not update security setting** ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleLimitPresetChange = (preset: SpendingLimitPresetId): void => {
    setLimitMode(preset)
    const option = SPENDING_LIMIT_OPTIONS.find((item) => item.value === preset)
    if (option && option.duffs !== null) {
      void updateSettings({ spendingLimitDuffs: option.duffs })
    } else if (settings) {
      setCustomLimitDash(settings.spendingLimitDuffs > 0n ? davToDash(settings.spendingLimitDuffs) : '2')
    }
  }

  const handleSaveCustomLimit = (): void => {
    const trimmed = customLimitDash.trim()
    if (!trimmed) return
    try {
      const parsed = dashToDuffs(trimmed)
      if (parsed < 0n) {
        toast.error('**Invalid amount** Enter a positive DASH amount.')
        return
      }
      void updateSettings({ spendingLimitDuffs: parsed })
    } catch {
      toast.error('**Invalid amount** Enter a valid DASH amount.')
    }
  }

  const handleDisablePin = async (): Promise<void> => {
    if (saving) return
    setSaving(true)
    try {
      const next = await API.disableQuickUnlock(walletId, 'pin')
      setSettings(next)
      await refreshSecuritySettings(walletId)
      toast.success('Quick Unlock PIN disabled.')
    } catch (error) {
      toast.error(`**Could not disable PIN** ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleDisableOs = async (): Promise<void> => {
    if (saving) return
    setSaving(true)
    try {
      const next = await API.disableQuickUnlock(walletId, 'os')
      setSettings(next)
      await refreshSecuritySettings(walletId)
      toast.success('OS quick unlock disabled.')
    } catch (error) {
      toast.error(`**Could not disable quick unlock** ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleEnrollOs = async (): Promise<void> => {
    if (!walletId || !osPassword || osPending) return
    setOsPending(true)
    setOsError(null)
    try {
      const result = await API.enrollQuickUnlock({ walletId, password: osPassword, mode: 'os' })
      if (!result.ok) {
        setOsError(result.error ?? 'Could not enable OS quick unlock.')
        return
      }
      setOsEnrollOpen(false)
      setOsPassword('')
      await loadSettings()
      await refreshSecuritySettings(walletId)
      toast.success(`${settings?.osAuthProvider ?? 'OS quick unlock'} enabled.`)
    } catch (error) {
      setOsError(getErrorMessage(error))
    } finally {
      setOsPending(false)
    }
  }

  if (loading && settings === null) {
    return (
      <div className="flex flex-col gap-[.625rem]">
        <SettingsRow label={SECURITY_COPY.sectionTitle}>
          <Text size={12} color="brand" opacity={50}>Loading…</Text>
        </SettingsRow>
      </div>
    )
  }

  return (
    <>
      <div className="flex flex-col gap-[.625rem]">
        <SettingsRow label={SECURITY_COPY.autoLockTitle} description={SECURITY_COPY.autoLockDescription}>
          <SegmentedControl
            options={AUTO_LOCK_OPTIONS.map((option) => ({ value: String(option.value), label: option.label }))}
            value={String(settings?.autoLockMinutes ?? 15)}
            onChange={(value) => { void updateSettings({ autoLockMinutes: Number(value) as AutoLockMinutes }) }}
          />
        </SettingsRow>

        <SettingsRow label={SECURITY_COPY.lockOnSleepTitle} description={SECURITY_COPY.lockOnSleepDescription}>
          <SwitchControl
            checked={settings?.lockOnSleep ?? true}
            label={SECURITY_COPY.lockOnSleepTitle}
            onChange={(checked) => { void updateSettings({ lockOnSleep: checked }) }}
          />
        </SettingsRow>

        <SettingsRow
          label={SECURITY_COPY.spendingLimitTitle}
          description={SECURITY_COPY.spendingLimitDescription}
        >
          <div className="flex flex-col items-end gap-2">
            <SegmentedControl
              options={SPENDING_LIMIT_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
              value={limitMode}
              onChange={handleLimitPresetChange}
            />
            {limitMode === 'custom' && (
              <div className="flex items-center gap-2">
                <Input
                  id="security-custom-spend-limit"
                  type="text"
                  inputMode="decimal"
                  placeholder={SECURITY_COPY.spendingLimitCustomPlaceholder}
                  value={customLimitDash}
                  variant="filled"
                  colorScheme="light"
                  onChange={(e) => setCustomLimitDash(e.target.value)}
                  className={`w-36 ${SETTINGS_INLINE_INPUT}`}
                />
                <Button
                  size="compact"
                  variant="solid"
                  colorScheme="primary-light"
                  disabled={saving || !customLimitDash.trim()}
                  onClick={handleSaveCustomLimit}
                >
                  Save
                </Button>
              </div>
            )}
          </div>
        </SettingsRow>

        <SettingsRow
          label={SECURITY_COPY.quickUnlockTitle}
          description={SECURITY_COPY.quickUnlockDescription}
        >
          <div className="flex flex-wrap items-center justify-end gap-2">
            {settings?.pinEnrolled ? (
              <>
                <Button
                  size="compact"
                  variant="solid"
                  colorScheme="primary-light"
                  disabled={saving || !walletId}
                  onClick={() => {
                    setPinModalMode('change')
                    setPinModalOpen(true)
                  }}
                >
                  {SECURITY_COPY.changePinButton}
                </Button>
                <Button
                  size="compact"
                  variant="outline"
                  colorScheme="red"
                  disabled={saving || !walletId}
                  onClick={() => { void handleDisablePin() }}
                >
                  {SECURITY_COPY.disablePinButton}
                </Button>
              </>
            ) : (
              <Button
                size="compact"
                variant="solid"
                colorScheme="primary-light"
                disabled={saving || !walletId}
                onClick={() => {
                  setPinModalMode('setup')
                  setPinModalOpen(true)
                }}
              >
                {SECURITY_COPY.setupPinButton}
              </Button>
            )}

            {settings?.osAuthAvailable ? (
              settings.osEnrolled ? (
                <Button
                  size="compact"
                  variant="outline"
                  colorScheme="red"
                  disabled={saving || !walletId}
                  onClick={() => { void handleDisableOs() }}
                >
                  {`Disable ${settings.osAuthProvider ?? 'OS auth'}`}
                </Button>
              ) : (
                <Button
                  size="compact"
                  variant="solid"
                  colorScheme="primary-light"
                  disabled={saving || !walletId}
                  onClick={() => {
                    setOsPassword('')
                    setOsError(null)
                    setOsEnrollOpen(true)
                  }}
                >
                  {`Enable ${settings.osAuthProvider ?? 'OS auth'}`}
                </Button>
              )
            ) : (
              <Text size={12} color="brand" opacity={50}>
                {SECURITY_COPY.quickUnlockOsUnavailable}
              </Text>
            )}
          </div>
        </SettingsRow>

        <SettingsRow label={SECURITY_COPY.hideOnLaunchTitle} description={SECURITY_COPY.hideOnLaunchDescription}>
          <SwitchControl
            checked={settings?.hideBalancesOnLaunch ?? false}
            label={SECURITY_COPY.hideOnLaunchTitle}
            onChange={(checked) => { void updateSettings({ hideBalancesOnLaunch: checked }) }}
          />
        </SettingsRow>

        <SettingsRow label={SECURITY_COPY.discreetModeTitle} description={SECURITY_COPY.discreetModeDescription}>
          <SwitchControl
            checked={!isBalanceVisible}
            label={SECURITY_COPY.discreetModeTitle}
            onChange={(checked) => setBalanceVisible(!checked)}
          />
        </SettingsRow>
      </div>

      <QuickPinModal
        open={pinModalOpen}
        mode={pinModalMode}
        walletId={walletId}
        attemptsUntilLockout={settings?.pinAttemptsUntilLockout ?? null}
        lockedUntilMs={settings?.pinLockedUntilMs ?? null}
        onClose={() => setPinModalOpen(false)}
        onSuccess={async () => {
          await loadSettings()
          await refreshSecuritySettings(walletId)
          toast.success(pinModalMode === 'change' ? 'Quick Unlock PIN updated.' : 'Quick Unlock PIN enabled.')
        }}
      />

      <Modal
        open={osEnrollOpen}
        onClose={() => {
          if (!osPending) setOsEnrollOpen(false)
        }}
        title={`Enable ${settings?.osAuthProvider ?? 'OS Quick Unlock'}`}
        description="Confirm your master password to enroll OS quick unlock for this wallet."
        size={ModalSize.Sm}
        dismissible={!osPending}
      >
        <div className="mt-4">
          <PasswordField
            id="os-quick-unlock-password"
            value={osPassword}
            onChange={(value) => {
              setOsError(null)
              setOsPassword(value)
            }}
            onSubmit={handleEnrollOs}
            error={osError}
            disabled={osPending}
          />
          <ModalActions
            secondary={{ label: 'Cancel', onClick: () => setOsEnrollOpen(false), disabled: osPending }}
            primary={{
              label: osPending ? 'Enabling…' : SECURITY_COPY.enableOsButton,
              onClick: () => { void handleEnrollOs() },
              disabled: !osPassword || osPending,
            }}
          />
        </div>
      </Modal>
    </>
  )
}
