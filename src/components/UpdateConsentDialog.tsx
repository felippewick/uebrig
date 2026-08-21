import { useEffect, useRef, useState } from 'react'
import { useLocale } from '../hooks/useLocale'
import appIconUrl from '../assets/app-logo.png'

interface Props {
  open: boolean
  onAccept: (autoInstall: boolean) => void
  onDecline: () => void
}

export function UpdateConsentDialog({ open, onAccept, onDecline }: Props) {
  const { t } = useLocale()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [autoInstall, setAutoInstall] = useState(true)

  useEffect(() => {
    const el = dialogRef.current
    if (!el) return
    if (open) {
      if (!el.open) el.showModal()
    } else if (el.open) {
      el.close()
    }
  }, [open])

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog update-consent-dialog"
      onCancel={(e) => {
        e.preventDefault()
        onDecline()
      }}
    >
      <div className="settings-dialog-inner update-consent-inner">
        <div className="update-consent-layout">
          <img
            src={appIconUrl}
            alt=""
            width={64}
            height={64}
            className="update-consent-icon"
          />
          <div className="update-consent-copy">
            <h2>{t('updateConsent.title')}</h2>
            <p>{t('updateConsent.body')}</p>
            <label className="update-consent-checkbox">
              <input
                type="checkbox"
                checked={autoInstall}
                onChange={(e) => setAutoInstall(e.target.checked)}
              />
              <span>{t('updateConsent.autoInstall')}</span>
            </label>
          </div>
        </div>
        <div className="manual-dialog-actions">
          <button type="button" className="btn-secondary" onClick={onDecline}>
            {t('updateConsent.decline')}
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => onAccept(autoInstall)}
          >
            {t('updateConsent.accept')}
          </button>
        </div>
      </div>
    </dialog>
  )
}
