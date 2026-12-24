import { useMemo, useState } from 'react'
import type { Contact } from '@renderer/api/types'
import {
  Button,
  DeleteIcon,
  HighlightedIdentifier,
  PencilIcon,
  PlusIcon,
  Text,
  Tooltip,
} from '@renderer/components/dash-ui-kit-extended'
import AddressQrModal from '@renderer/components/modal/AddressQrModal'
import CopyButton from '@renderer/components/ui/CopyButton'
import CustomBadge from '@renderer/components/ui/CustomBadge'
import Modal from '@renderer/components/ui/Modal'
import ModalActions from '@renderer/components/ui/ModalActions'
import NoResults from '@renderer/components/ui/NoResults'
import QrButton from '@renderer/components/ui/QrButton'
import RetryButton from '@renderer/components/ui/RetryButton'
import SearchField from '@renderer/components/ui/SearchField'
import ListSkeleton from '@renderer/components/ui/Skeleton'
import { toast } from '@renderer/components/ui/Toast'
import { ADDRESS_BOOK_LABEL_MAX_LENGTH } from '@renderer/constants/addressBook'
import { CONTACT_IDENTIFIER_CLASS, FIELD_INVALID, FIELD_SUBTLE } from '@renderer/constants/addressField'
import { ADDRESS_ROW_ICON_BUTTON_CLASS } from '@renderer/constants/addressRow'
import { SURFACE_ROW } from '@renderer/constants/surfaces'
import { SIGN_VERIFY_INPUT_CLASS, TOOLS_ADDRESS_BOOK_COPY } from '@renderer/constants/tools'
import { useAuth } from '@renderer/contexts/AuthContext'
import { ModalActionTone } from '@renderer/enums/ModalActionTone'
import { ModalSize } from '@renderer/enums/ModalSize'
import { NoResultsTone } from '@renderer/enums/NoResultsTone'
import { useAddressBook } from '@renderer/hooks/useAddressBook'
import type { AddressBookTabProps } from '@renderer/types/Tools'
import { isValidDashAddress } from '@renderer/utils/address'
import { getErrorMessage } from '@renderer/utils/error'

export default function AddressBookTab(_props: AddressBookTabProps): React.JSX.Element {
  const { status } = useAuth()
  const network = status?.network ?? 'mainnet'
  const { contacts, loading, err, reload, addContact, updateContact, deleteContact } = useAddressBook()

  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Contact | 'new' | null>(null)
  const [labelInput, setLabelInput] = useState('')
  const [addressInput, setAddressInput] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<Contact | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [qrAddress, setQrAddress] = useState<{ address: string; title: string } | null>(null)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return contacts
    return contacts.filter(
      contact => contact.label.toLowerCase().includes(needle) || contact.address.toLowerCase().includes(needle),
    )
  }, [contacts, query])

  const openAdd = (): void => {
    setEditing('new')
    setLabelInput('')
    setAddressInput('')
    setFormError(null)
  }

  const openEdit = (contact: Contact): void => {
    setEditing(contact)
    setLabelInput(contact.label)
    setAddressInput(contact.address)
    setFormError(null)
  }

  const handleSave = async (): Promise<void> => {
    const label = labelInput.trim()
    const address = addressInput.trim()
    if (!label || !address) {
      setFormError(TOOLS_ADDRESS_BOOK_COPY.requiredError)
      return
    }
    if (!isValidDashAddress(address, network)) {
      setFormError(TOOLS_ADDRESS_BOOK_COPY.invalidAddressError)
      return
    }
    const editingId = editing && editing !== 'new' ? editing.id : null
    if (contacts.some(contact => contact.id !== editingId && contact.address === address)) {
      setFormError(TOOLS_ADDRESS_BOOK_COPY.duplicateAddressError)
      return
    }

    setSaving(true)
    setFormError(null)
    try {
      if (editing === 'new') {
        await addContact(label, address)
      } else if (editing) {
        await updateContact(editing, label, address)
      }
      toast.success(TOOLS_ADDRESS_BOOK_COPY.savedToast)
      setEditing(null)
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (): Promise<void> => {
    if (!deleting || deleteBusy) return
    setDeleteBusy(true)
    try {
      await deleteContact(deleting.id)
      toast.success(TOOLS_ADDRESS_BOOK_COPY.deletedToast)
      setDeleting(null)
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setDeleteBusy(false)
    }
  }

  return (
    <div className={'flex flex-col gap-4'}>
      <div className={'flex flex-wrap items-center gap-2'}>
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder={TOOLS_ADDRESS_BOOK_COPY.searchPlaceholder}
          ariaLabel={TOOLS_ADDRESS_BOOK_COPY.searchPlaceholder}
          className={'min-w-48 flex-1'}
        />
        <CustomBadge text={String(filtered.length)} variant={'accent'} size={'xs'} />
        <Button
          type={'button'}
          size={'compact'}
          colorScheme={'primary'}
          onClick={openAdd}
          className={'shrink-0 gap-1.5 rounded-xl normal-case!'}
        >
          <PlusIcon size={12} color={'currentColor'} />
          {TOOLS_ADDRESS_BOOK_COPY.addButton}
        </Button>
      </div>

      {loading ? (
        <ListSkeleton rows={4} rowClassName={'h-[4rem] rounded-[.875rem]'} />
      ) : err ? (
        <NoResults
          tone={NoResultsTone.Error}
          noResults={err}
          action={<RetryButton onRetry={reload} />}
        />
      ) : filtered.length === 0 ? (
        <NoResults
          noResults={query.trim() ? TOOLS_ADDRESS_BOOK_COPY.emptySearch : TOOLS_ADDRESS_BOOK_COPY.empty}
          action={!query.trim() ? (
            <Button type={'button'} size={'compact'} colorScheme={'primary'} onClick={openAdd} className={'rounded-xl normal-case!'}>
              {TOOLS_ADDRESS_BOOK_COPY.addButton}
            </Button>
          ) : undefined}
        />
      ) : (
        <div className={'flex flex-col gap-2'}>
          {filtered.map(contact => (
            <div key={contact.id} className={`flex items-start justify-between gap-3 ${SURFACE_ROW}`}>
              <div className={'flex min-w-0 flex-1 flex-col gap-1'}>
                <div className={'flex flex-wrap items-center gap-2'}>
                  <Text size={14} weight={'bold'} color={'brand'} className={'break-words'}>
                    {contact.label}
                  </Text>
                  <CustomBadge text={contact.network} variant={'muted'} size={'xs'} />
                </div>
                <HighlightedIdentifier className={`${CONTACT_IDENTIFIER_CLASS} break-all`}>
                  {contact.address}
                </HighlightedIdentifier>
              </div>
              <div className={'flex shrink-0 items-center gap-1.5 pt-0.5'}>
                <CopyButton text={contact.address} label={TOOLS_ADDRESS_BOOK_COPY.copyLabel} />
                <Tooltip label={TOOLS_ADDRESS_BOOK_COPY.qrLabel}>
                  <QrButton onClick={() => setQrAddress({ address: contact.address, title: contact.label })} />
                </Tooltip>
                <Tooltip label={TOOLS_ADDRESS_BOOK_COPY.editLabel}>
                  <button
                    type={'button'}
                    aria-label={`${TOOLS_ADDRESS_BOOK_COPY.editLabel} ${contact.label}`}
                    onClick={() => openEdit(contact)}
                    className={ADDRESS_ROW_ICON_BUTTON_CLASS}
                  >
                    <PencilIcon size={10} color={'currentColor'} className={'dash-text-default opacity-50'} />
                  </button>
                </Tooltip>
                <Tooltip label={TOOLS_ADDRESS_BOOK_COPY.deleteLabel}>
                  <button
                    type={'button'}
                    aria-label={`${TOOLS_ADDRESS_BOOK_COPY.deleteLabel} ${contact.label}`}
                    onClick={() => setDeleting(contact)}
                    className={ADDRESS_ROW_ICON_BUTTON_CLASS}
                  >
                    <DeleteIcon size={10} color={'currentColor'} className={'dash-text-default opacity-50'} />
                  </button>
                </Tooltip>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing !== null && (
        <Modal
          open
          onClose={() => { if (!saving) setEditing(null) }}
          title={editing === 'new' ? TOOLS_ADDRESS_BOOK_COPY.addTitle : TOOLS_ADDRESS_BOOK_COPY.editTitle}
          size={ModalSize.Sm}
        >
          <div className={'mt-4 flex flex-col gap-3'}>
            <label className={'flex flex-col gap-1.5'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{TOOLS_ADDRESS_BOOK_COPY.labelField}</Text>
              <input
                type={'text'}
                maxLength={ADDRESS_BOOK_LABEL_MAX_LENGTH}
                value={labelInput}
                disabled={saving}
                autoFocus
                onChange={(e) => { setFormError(null); setLabelInput(e.target.value) }}
                placeholder={TOOLS_ADDRESS_BOOK_COPY.labelPlaceholder}
                className={`${FIELD_SUBTLE} h-12 px-4 text-sm font-medium outline-none dash-text-default`}
              />
            </label>
            <label className={'flex flex-col gap-1.5'}>
              <Text size={12} weight={'medium'} color={'brand'} opacity={50}>{TOOLS_ADDRESS_BOOK_COPY.addressField}</Text>
              <input
                type={'text'}
                value={addressInput}
                disabled={saving}
                onChange={(e) => { setFormError(null); setAddressInput(e.target.value) }}
                placeholder={TOOLS_ADDRESS_BOOK_COPY.addressPlaceholder}
                className={`${SIGN_VERIFY_INPUT_CLASS} ${formError ? FIELD_INVALID : ''}`}
              />
            </label>
            {formError && <Text size={12} weight={'medium'} color={'red'}>{formError}</Text>}
          </div>
          <ModalActions
            secondary={{ label: TOOLS_ADDRESS_BOOK_COPY.cancelButton, onClick: () => setEditing(null), disabled: saving }}
            primary={{
              label: saving ? TOOLS_ADDRESS_BOOK_COPY.savingButton : TOOLS_ADDRESS_BOOK_COPY.saveButton,
              onClick: () => void handleSave(),
              loading: saving,
            }}
          />
        </Modal>
      )}

      {deleting && (
        <Modal
          open
          onClose={() => { if (!deleteBusy) setDeleting(null) }}
          title={TOOLS_ADDRESS_BOOK_COPY.deleteTitle}
          description={TOOLS_ADDRESS_BOOK_COPY.deleteBody.replace('{label}', deleting.label)}
          size={ModalSize.Sm}
        >
          <ModalActions
            tone={ModalActionTone.Danger}
            secondary={{ label: TOOLS_ADDRESS_BOOK_COPY.cancelButton, onClick: () => setDeleting(null), disabled: deleteBusy }}
            primary={{
              label: deleteBusy ? TOOLS_ADDRESS_BOOK_COPY.deletingButton : TOOLS_ADDRESS_BOOK_COPY.deleteButton,
              onClick: () => void handleDelete(),
              loading: deleteBusy,
            }}
          />
        </Modal>
      )}

      {qrAddress && (
        <AddressQrModal
          address={qrAddress.address}
          title={qrAddress.title}
          onClose={() => setQrAddress(null)}
        />
      )}
    </div>
  )
}
