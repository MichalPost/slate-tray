import { AlertTriangle, ShieldAlert } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useUIStore } from '../../stores/uiStore'

export function ConfirmModal() {
  const { confirmRequest, resolveConfirm } = useUIStore()

  return (
    <AlertDialog
      open={Boolean(confirmRequest)}
      onOpenChange={(open) => {
        if (!open && confirmRequest) {
          resolveConfirm('cancel')
        }
      }}
    >
      {confirmRequest && (
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-start gap-3">
              <div
                className={
                  confirmRequest.danger
                    ? 'flex size-9 shrink-0 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/12 text-destructive'
                    : 'flex size-9 shrink-0 items-center justify-center rounded-lg border border-warning/30 bg-warning/12 text-warning'
                }
              >
                {confirmRequest.danger ? <ShieldAlert size={18} /> : <AlertTriangle size={18} />}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <AlertDialogTitle>{confirmRequest.title}</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
                    {confirmRequest.message}
                  </div>
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button size="sm" variant="outline" onClick={() => resolveConfirm('cancel')}>
              {confirmRequest.cancelText ?? '取消'}
            </Button>
            {confirmRequest.alternateText && (
              <Button size="sm" variant="secondary" onClick={() => resolveConfirm('alternate')}>
                {confirmRequest.alternateText}
              </Button>
            )}
            <Button
              size="sm"
              variant={confirmRequest.danger ? 'danger' : 'primary'}
              onClick={() => resolveConfirm('confirm')}
            >
              {confirmRequest.confirmText ?? '确定'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  )
}
