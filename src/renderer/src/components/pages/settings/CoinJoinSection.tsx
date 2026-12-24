import { useCallback, useEffect, useState } from 'react'
import { API } from '@renderer/api'
import type { CoinJoinSettingsDto } from '@renderer/api/types'
import { Button, Input, Text } from '@renderer/components/dash-ui-kit-extended'
import { SettingsRow, SwitchControl } from '@renderer/components/pages/connectionSettings/SettingsControls'
import { toast } from '@renderer/components/ui/Toast'
import {
  COINJOIN_COPY,
  COINJOIN_MAX_AMOUNT_DASH,
  COINJOIN_MAX_ROUNDS,
  COINJOIN_MAX_SESSIONS,
  COINJOIN_MIN_AMOUNT_DASH,
  COINJOIN_MIN_ROUNDS,
  COINJOIN_MIN_SESSIONS,
} from '@renderer/constants/coinjoin'
import { SETTINGS_INLINE_INPUT } from '@renderer/constants/settingsControls'
import { validateCoinJoinSettingsForm } from '@renderer/utils/coinjoin'
import { getErrorMessage } from '@renderer/utils/error'

const DUFFS_PER_DASH_NUM = 100_000_000n

export default function CoinJoinSection({ walletId }: { walletId: string | null }): React.JSX.Element {
  const [settings, setSettings] = useState<CoinJoinSettingsDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [rounds, setRounds] = useState('4')
  const [targetDash, setTargetDash] = useState('1000')
  const [parallelSessions, setParallelSessions] = useState('4')

  const load = useCallback(async () => {
    if (!walletId) {
      setSettings(null)
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const next = await API.getCoinJoinSettings(walletId)
      setSettings(next)
      setRounds(String(next.targetRounds))
      setTargetDash(String(next.targetAmountDuffs / DUFFS_PER_DASH_NUM))
      setParallelSessions(String(next.parallelSessions))
    } catch (err) {
      toast.error(`**CoinJoin settings failed** ${getErrorMessage(err)}`)
    } finally {
      setLoading(false)
    }
  }, [walletId])

  useEffect(() => {
    void load()
  }, [load])

  const patch = async (update: Parameters<typeof API.setCoinJoinSettings>[1]): Promise<void> => {
    if (!walletId || saving) return
    setSaving(true)
    try {
      const next = await API.setCoinJoinSettings(walletId, update)
      setSettings(next)
      setRounds(String(next.targetRounds))
      setTargetDash(String(next.targetAmountDuffs / DUFFS_PER_DASH_NUM))
      setParallelSessions(String(next.parallelSessions))
    } catch (err) {
      toast.error(`**Save failed** ${getErrorMessage(err)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleSaveNumbers = async (): Promise<void> => {
    const parsedRounds = Number(rounds.trim())
    const parsedTarget = Number(targetDash.trim())
    const parsedSessions = Number(parallelSessions.trim())
    const error = validateCoinJoinSettingsForm({
      targetRounds: parsedRounds,
      targetDash: parsedTarget,
      parallelSessions: parsedSessions,
    })
    if (error) {
      toast.error(`**Invalid settings** ${error}`)
      return
    }
    await patch({
      targetRounds: parsedRounds,
      targetAmountDuffs: BigInt(parsedTarget) * DUFFS_PER_DASH_NUM,
      parallelSessions: parsedSessions,
    })
    toast.success('CoinJoin settings saved.')
  }

  const handleRestoreDefaults = async (): Promise<void> => {
    await patch({
      targetRounds: 4,
      targetAmountDuffs: 1000n * DUFFS_PER_DASH_NUM,
      multiSession: false,
      parallelSessions: 4,
      denominationGoal: 50,
      denominationCap: 300,
    })
    toast.success('CoinJoin defaults restored.')
  }

  if (loading && !settings) {
    return (
      <div className="flex flex-col gap-[.625rem]">
        <SettingsRow label={COINJOIN_COPY.settingsSectionTitle}>
          <Text size={12} color="brand" opacity={50}>Loading…</Text>
        </SettingsRow>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-[.625rem]">
      <SettingsRow label={COINJOIN_COPY.settingsEnabled} description={COINJOIN_COPY.settingsEnabledDesc}>
        <SwitchControl
          checked={settings?.enabled ?? false}
          label={COINJOIN_COPY.settingsEnabled}
          onChange={enabled => { void patch({ enabled }) }}
        />
      </SettingsRow>
      <SettingsRow label={COINJOIN_COPY.settingsRounds} description={COINJOIN_COPY.settingsRoundsDesc}>
        <Input
          id="coinjoin-settings-rounds"
          type="number"
          min={COINJOIN_MIN_ROUNDS}
          max={COINJOIN_MAX_ROUNDS}
          value={rounds}
          variant="filled"
          colorScheme="light"
          disabled={!walletId || saving}
          onChange={e => setRounds(e.target.value)}
          className={`w-28 ${SETTINGS_INLINE_INPUT}`}
        />
      </SettingsRow>
      <SettingsRow label={COINJOIN_COPY.settingsTarget} description={COINJOIN_COPY.settingsTargetDesc}>
        <Input
          id="coinjoin-settings-target"
          type="number"
          min={COINJOIN_MIN_AMOUNT_DASH}
          max={COINJOIN_MAX_AMOUNT_DASH}
          value={targetDash}
          variant="filled"
          colorScheme="light"
          disabled={!walletId || saving}
          onChange={e => setTargetDash(e.target.value)}
          className={`w-36 ${SETTINGS_INLINE_INPUT}`}
        />
      </SettingsRow>
      <SettingsRow label={COINJOIN_COPY.settingsMultiSession} description={COINJOIN_COPY.settingsMultiSessionDesc}>
        <SwitchControl
          checked={settings?.multiSession ?? false}
          label={COINJOIN_COPY.settingsMultiSession}
          onChange={multiSession => { void patch({ multiSession }) }}
        />
      </SettingsRow>
      <SettingsRow label={COINJOIN_COPY.settingsParallel} description={COINJOIN_COPY.settingsParallelDesc}>
        <Input
          id="coinjoin-settings-parallel"
          type="number"
          min={COINJOIN_MIN_SESSIONS}
          max={COINJOIN_MAX_SESSIONS}
          value={parallelSessions}
          variant="filled"
          colorScheme="light"
          disabled={!walletId || saving || !settings?.multiSession}
          onChange={e => setParallelSessions(e.target.value)}
          className={`w-28 ${SETTINGS_INLINE_INPUT}`}
        />
      </SettingsRow>
      <SettingsRow label="Save parameters">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="compact"
            variant="outline"
            colorScheme="primary-light"
            disabled={!walletId || saving}
            onClick={() => { void handleRestoreDefaults() }}
          >
            {COINJOIN_COPY.restoreDefaults}
          </Button>
          <Button
            type="button"
            size="compact"
            variant="solid"
            colorScheme="primary-light"
            disabled={!walletId || saving}
            onClick={() => { void handleSaveNumbers() }}
          >
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </SettingsRow>
    </div>
  )
}
