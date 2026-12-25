import { X } from 'lucide-react';
import { useStore } from '../store';
import { cn } from '../lib/utils';

export const Toasts = () => {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);

  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={cn('toast', toast.tone)}>
          <span className="toast-msg">{toast.message}</span>
          {toast.actionLabel && (
            <button
              className="toast-action"
              type="button"
              onClick={() => {
                toast.onAction?.();
                dismiss(toast.id);
              }}
            >
              {toast.actionLabel}
            </button>
          )}
          <button className="toast-x" onClick={() => dismiss(toast.id)} type="button" aria-label="close">
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
};
