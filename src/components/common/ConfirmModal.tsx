import { AlertTriangle, HelpCircle } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'
import { useUIStore } from '../../stores/uiStore'

export function ConfirmModal() {
  const { confirmRequest, resolveConfirm } = useUIStore()
  if (!confirmRequest) return null

  const {
    title,
    message,
    confirmText = '确定',
    cancelText = '取消',
    alternateText,
    danger,
  } = confirmRequest
  const Icon = danger ? AlertTriangle : HelpCircle

  return (
    <Modal title={title} open onClose={() => resolveConfirm('cancel')} width="max-w-sm">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <Icon
            size={20}
            className={danger ? 'text-danger shrink-0 mt-0.5' : 'text-accent shrink-0 mt-0.5'}
          />
          <div className="min-w-0 text-sm text-text leading-6">
            {typeof message === 'string' ? <p>{message}</p> : message}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => resolveConfirm('cancel')}>
            {cancelText}
          </Button>
          {alternateText && (
            <Button size="sm" variant="secondary" onClick={() => resolveConfirm('alternate')}>
              {alternateText}
            </Button>
          )}
          <Button
            size="sm"
            variant={danger ? 'danger' : 'primary'}
            onClick={() => resolveConfirm('confirm')}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
