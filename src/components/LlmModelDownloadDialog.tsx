import { useEffect, useRef } from 'react'
import { useLocale } from '../hooks/useLocale'
import { LlmProgressBar } from './LlmProgressBar'
import { LLM_MODEL_BYTES, type LlmModelDownloadProgress } from '../lib/llmCategorize'

interface Props {
  open: boolean
  downloading: boolean
  progress: LlmModelDownloadProgress | null
  error: string | null
  onConfirm: () => void
  onCancel: () => void
}

function formatSizeMb(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`
}

export function LlmModelDownloadDialog({
  open,
  downloading,
  progress,
  error,
  onConfirm,
  onCancel,
}: Props) {
  const { t } = useLocale()
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const el = dialogRef.current
    if (!el) return
    if (open) {
      if (!el.open) el.showModal()
    } else if (el.open) {
      el.close()
    }
  }, [open])

  const total = progress?.total ?? LLM_MODEL_BYTES
  const done = progress?.downloaded ?? 0

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog llm-model-download-dialog"
      onClose={onCancel}
    >
      <div className="settings-dialog-inner">
        <header className="settings-dialog-header">
          <div className="settings-dialog-heading">
            <h2>{t('llmModel.title')}</h2>
          </div>
        </header>

        <p className="settings-intro">{t('llmModel.body')}</p>
        <p className="privacy-note">{t('llmModel.privacy')}</p>
        <p className="muted small">
          {t('llmModel.size', { size: formatSizeMb(LLM_MODEL_BYTES) })}
        </p>

        {downloading && progress ? (
          <LlmProgressBar
            done={done}
            total={total}
            label={t('llmModel.progress', {
              done: formatSizeMb(done),
              total: formatSizeMb(total),
            })}
          />
        ) : null}

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="manual-dialog-actions">
          <button
            type="button"
            className="btn-secondary"
            disabled={downloading}
            onClick={onCancel}
          >
            {t('llmModel.cancel')}
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={downloading}
            onClick={onConfirm}
          >
            {downloading ? t('llmModel.downloading') : t('llmModel.download')}
          </button>
        </div>
      </div>
    </dialog>
  )
}
