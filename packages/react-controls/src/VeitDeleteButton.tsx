import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { useVeitPopupTexts, VeitConfirm, type VeitRemoveConfirm } from '@veit/react-dialog';
import { VEIT_DELETE_ICON_BUTTON_CLASS } from './VeitFormPrimitives.js';

export type VeitDeleteButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  children: ReactNode;
  icon?: ReactNode;
  /** Öffnet vor der Aktion eine Rückfrage; bei Bestätigung wird `onClick` ausgeführt. */
  deleteConfirm?: VeitRemoveConfirm;
  onClick?: ButtonHTMLAttributes<HTMLButtonElement>['onClick'];
};

export function VeitDeleteButton({
  children,
  className = '',
  icon,
  deleteConfirm,
  onClick,
  disabled,
  ...rest
}: VeitDeleteButtonProps) {
  const texts = useVeitPopupTexts();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const runAction = async () => {
    if (!onClick) return;
    await Promise.resolve(
      onClick({ preventDefault() {}, stopPropagation() {} } as React.MouseEvent<HTMLButtonElement>),
    );
  };

  const isIconOnly = className.includes(VEIT_DELETE_ICON_BUTTON_CLASS);
  const sizeClass = isIconOnly ? '' : 'min-h-10';

  return (
    <>
      <button
        className={`${isIconOnly ? '' : `btn ${sizeClass} btn-destructive`} ${className}`.trim()}
        disabled={disabled}
        onClick={
          deleteConfirm
            ? (e) => {
                e.preventDefault();
                if (disabled) return;
                setConfirmOpen(true);
              }
            : onClick
        }
        {...rest}
        type="button"
      >
        {icon ?? <Trash2 className="h-4 w-4 shrink-0" aria-hidden />}
        {children}
      </button>
      {deleteConfirm ? (
        <VeitConfirm
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          title={deleteConfirm.title}
          message={deleteConfirm.message}
          confirmLabel={deleteConfirm.confirmLabel ?? texts.delete}
          destructive
          onConfirm={runAction}
          busy={disabled}
        />
      ) : null}
    </>
  );
}
