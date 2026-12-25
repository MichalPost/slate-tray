import { X, Info, CheckCircle, AlertTriangle, AlertCircle } from 'lucide-react'
import { useUIStore } from '../../stores/uiStore'

const icons = {
  info: Info,
  success: CheckCircle,
  warning: AlertTriangle,
  error: AlertCircle,
}

const colors = {
  info: 'bg-info/10 border-info/40 text-info',
  success: 'bg-success/10 border-success/40 text-success',
  warning: 'bg-warning/10 border-warning/40 text-warning',
  error: 'bg-danger/10 border-danger/40 text-danger',
}

export function AlertBar() {
  const { alerts, removeAlert } = useUIStore()
  if (!alerts.length) return null
  return (
    <div className="flex flex-col gap-1 px-3 py-2">
      {alerts.map((alert) => {
        const Icon = icons[alert.type]
        return (
          <div
            key={alert.id}
            className={`flex items-center gap-2 px-3 py-2 rounded border text-sm ${colors[alert.type]}`}
          >
            <Icon size={14} className="shrink-0" />
            <span className="flex-1">{alert.message}</span>
            <button onClick={() => removeAlert(alert.id)} className="hover:opacity-70">
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
