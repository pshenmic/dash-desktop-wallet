import { useEffect, useId, useState } from 'react'
import { Button, Text } from '@renderer/components/dash-ui-kit-extended'
import { CheckIcon, PencilIcon } from '@renderer/components/dash-ui-kit-extended/icons'
import DropdownField from '@renderer/components/ui/DropdownField'
import Spinner from '@renderer/components/ui/Spinner'
import { FIELD_COMPACT, FIELD_CONTROL_HEIGHT, ICON_CHIP } from '@renderer/constants/surfaces'
import {
  MAX_TRANSACTION_NOTE_CHARS,
  TAX_CATEGORY_SELECT_OPTIONS,
} from '@renderer/constants/transactionNotes'
import { TRANSACTION_DETAIL_CARD_CLASS } from '@renderer/constants/transactionsPage'
import type { TaxCategory, TransactionNoteDto } from '@renderer/api/types'
import { getErrorMessage } from '@renderer/utils/error'

interface TransactionNoteSectionProps {
  txid: string
  noteEntry?: TransactionNoteDto | null
  onSave?: (txid: string, note: string | null, taxCategory: TaxCategory | null) => Promise<TransactionNoteDto | null>
}

export default function TransactionNoteSection({
  txid,
  noteEntry,
  onSave,
}: TransactionNoteSectionProps): React.JSX.Element {
  const noteInputId = useId()
  const storedNote = noteEntry?.note ?? ''
  const storedCategory = noteEntry?.taxCategory ?? ''

  const [note, setNote] = useState(storedNote)
  const [category, setCategory] = useState<string>(storedCategory)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    setNote(storedNote)
    setCategory(storedCategory)
    setStatus('idle')
    setErrorMessage(null)
  }, [txid, storedNote, storedCategory])

  if (!onSave) return <></>

  const trimmedNote = note.trim()
  const dirty = trimmedNote !== storedNote || category !== storedCategory
  const hasAnyValue = trimmedNote.length > 0 || category !== ''

  const handleSave = async (): Promise<void> => {
    if (!dirty || status === 'saving') return
    setStatus('saving')
    setErrorMessage(null)
    try {
      await onSave(
        txid,
        trimmedNote.length > 0 ? trimmedNote : null,
        category === '' ? null : (category as TaxCategory),
      )
      setStatus('saved')
    } catch (err) {
      setStatus('error')
      setErrorMessage(getErrorMessage(err))
    }
  }

  const handleClear = async (): Promise<void> => {
    if (status === 'saving') return
    setNote('')
    setCategory('')
    if (storedNote === '' && storedCategory === '') {
      setStatus('idle')
      setErrorMessage(null)
      return
    }
    setStatus('saving')
    setErrorMessage(null)
    try {
      await onSave(txid, null, null)
      setStatus('saved')
    } catch (err) {
      setStatus('error')
      setErrorMessage(getErrorMessage(err))
    }
  }

  return (
    <section className={TRANSACTION_DETAIL_CARD_CLASS} aria-label={'Note and tax category'}>
      <div className={'flex flex-wrap items-center justify-between gap-3'}>
        <div className={'flex items-center gap-[.625rem]'}>
          <span className={ICON_CHIP}>
            <PencilIcon size={14} color={'currentColor'} className={'dash-text-primary'} />
          </span>
          <div className={'flex flex-col gap-0.5'}>
            <Text size={14} weight={'medium'} color={'brand'}>
              Note &amp; tax category
            </Text>
            <Text size={12} weight={'medium'} color={'brand'} opacity={50}>
              Stored privately on this device and included in CSV exports
            </Text>
          </div>
        </div>
        {status === 'saved' && !dirty && (
          <span role={'status'} className={'inline-flex items-center gap-1.5 rounded-lg dash-block-accent-10 px-2.5 py-1 text-xs font-medium dash-text-primary'}>
            <CheckIcon size={12} color={'currentColor'} className={'[&_circle]:hidden'} />
            Saved
          </span>
        )}
      </div>

      <div className={'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,16rem)_1fr]'}>
        <div className={'flex flex-col gap-2'}>
          <Text size={12} weight={'medium'} color={'brand'} opacity={60}>
            Tax category
          </Text>
          <DropdownField
            ariaLabel={'Tax category'}
            options={TAX_CATEGORY_SELECT_OPTIONS}
            value={category}
            onChange={(value) => {
              setCategory(value)
              setStatus('idle')
              setErrorMessage(null)
            }}
            triggerClassName={`${FIELD_COMPACT} ${FIELD_CONTROL_HEIGHT}`}
            textSize={14}
          />
        </div>

        <div className={'flex flex-col gap-2'}>
          <div className={'flex items-center justify-between gap-2'}>
            <label htmlFor={noteInputId} className={'text-xs font-medium text-dash-primary-dark-blue/60 dark:text-white/60'}>
              Private note
            </label>
            {note.length > 0 && (
              <Text size={10} weight={'medium'} color={'brand'} opacity={40}>
                {note.length.toLocaleString('en-US')} / {MAX_TRANSACTION_NOTE_CHARS.toLocaleString('en-US')}
              </Text>
            )}
          </div>
          <textarea
            id={noteInputId}
            value={note}
            maxLength={MAX_TRANSACTION_NOTE_CHARS}
            rows={3}
            placeholder={'Add a private memo for yourself or tax reporting...'}
            onChange={(event) => {
              setNote(event.target.value)
              setStatus('idle')
              setErrorMessage(null)
            }}
            className={'w-full resize-y rounded-2xl border border-dash-primary-dark-blue/15 dark:border-white/20 bg-transparent px-4 py-3 text-sm font-medium text-dash-primary-dark-blue dark:text-white placeholder:text-dash-primary-dark-blue/35 dark:placeholder:text-white/35 focus:border-dash-brand dark:focus:border-dash-mint focus:outline-none'}
          />
        </div>
      </div>

      {status === 'error' && errorMessage && (
        <div role={'alert'} className={'rounded-xl bg-dash-red-5 dark:bg-dash-red-15 px-3 py-2 text-xs font-medium text-dash-red'}>
          Could not save note: {errorMessage}
        </div>
      )}

      <div className={'flex items-center justify-end gap-2'}>
        {hasAnyValue && (
          <Button
            type={'button'}
            size={'compact'}
            variant={'outline'}
            colorScheme={'primary-light'}
            disabled={status === 'saving'}
            onClick={() => void handleClear()}
            className={'rounded-xl px-4'}
          >
            Clear
          </Button>
        )}
        <Button
          type={'button'}
          size={'compact'}
          variant={'solid'}
          colorScheme={'primary'}
          disabled={!dirty || status === 'saving'}
          onClick={() => void handleSave()}
          className={'rounded-xl px-5 gap-2'}
        >
          {status === 'saving' && <Spinner size={14} className={'text-current'} />}
          Save note
        </Button>
      </div>
    </section>
  )
}
