/** In-app confirmation dialog for destructive actions (never the browser's confirm()). */
import React from 'react';
import { AlertCircle } from 'lucide-react';

export interface ConfirmDialogProps {
  /** Id for the heading, so several dialogs on a page stay unique. */
  id: string;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  /** Confirm button text while `isBusy`. */
  busyLabel: string;
  isBusy?: boolean;
  /** Shown under the description when the last attempt failed. */
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Render a modal asking the learner to confirm a destructive action.
 *
 * Tapping the backdrop cancels, except while the action is running.
 *
 * Args:
 *   props: Heading, body, button labels, busy and error state, and callbacks.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  id,
  title,
  description,
  confirmLabel,
  busyLabel,
  isBusy = false,
  error,
  onConfirm,
  onCancel
}) => (
  <div
    role="dialog"
    aria-modal="true"
    aria-labelledby={`${id}-title`}
    className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 backdrop-blur-xs p-4 animate-in fade-in duration-200"
    onClick={(e) => {
      if (e.target === e.currentTarget && !isBusy) onCancel();
    }}
  >
    <div className="w-full max-w-sm bg-surface border border-line rounded-[24px] p-6 shadow-2xl space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-full bg-coral-tint text-coral flex items-center justify-center shrink-0">
          <AlertCircle className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="space-y-1 min-w-0">
          <h3 id={`${id}-title`} className="font-display text-lg font-semibold text-ink">
            {title}
          </h3>
          <p className="text-xs text-ink-muted">{description}</p>
          {error && (
            <p role="alert" className="text-xs text-red-700 pt-1">
              {error}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        <button
          type="button"
          disabled={isBusy}
          onClick={onCancel}
          className="min-h-[48px] px-4 py-2.5 rounded-xl text-sm font-semibold text-ink-muted hover:bg-canvas transition-colors focus:outline-none focus:ring-2 focus:ring-cobalt/40"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={isBusy}
          onClick={onConfirm}
          className="min-h-[48px] px-5 py-2.5 rounded-xl text-sm font-semibold bg-coral text-canvas hover:bg-coral/90 transition-colors focus:outline-none focus:ring-2 focus:ring-coral/50 shadow-xs"
        >
          {isBusy ? busyLabel : confirmLabel}
        </button>
      </div>
    </div>
  </div>
);
