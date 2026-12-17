import { useCallback, type ReactNode } from 'react';

import type { PlaybackCommand } from '@/bridge/playback-status';
import { useDialogNav } from '@/features/menu/hooks/use-dialog-nav';
import type { PlaybackAction } from '@/features/playback/lib/playback-actions';
import { t, useTranslation } from '@/i18n';
import { Button } from '@/shared/components/ui/button';
import { Kbd } from '@/shared/components/ui/kbd';
import { cn } from '@/shared/utils/cn';

const RING = 'ring-2 ring-primary';
const NO_FOCUS_RING = 'focus-visible:ring-0 focus-visible:border-transparent';

export type PlaybackButtonAction = {
  id: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  shortcut?: string;
  variant?: PlaybackAction['variant'];
};

const EMPTY_ACTIONS: PlaybackButtonAction[] = [];

type PlaybackActionButtonsProps = {
  actions: PlaybackAction[];
  onCommand: (command: PlaybackCommand) => void;
  /** Enables keyboard/gamepad focus rings for the surface that owns the screen. */
  open: boolean;
  /** Back input on this surface; the caller decides what it means. */
  onBack?: () => void;
  disabled?: boolean;
  className?: string;
  /** Touch surfaces need taller buttons than the TV/desktop overlay. */
  buttonClassName?: string;
  /** Extra surface-specific actions rendered after the shared list. */
  trailing?: ReactNode;
  additionalActions?: PlaybackButtonAction[];
};

/**
 * Renders the action list from `playbackActions`. Shared by every surface that
 * offers playback actions so the buttons, their order, and their focus order
 * cannot drift apart.
 */
export function PlaybackActionButtons({
  actions,
  onCommand,
  open,
  onBack,
  disabled,
  className,
  buttonClassName,
  trailing,
  additionalActions = EMPTY_ACTIONS,
}: PlaybackActionButtonsProps) {
  useTranslation();
  const buttons: PlaybackButtonAction[] = [
    ...actions.map((action) => ({
      id: action.command,
      label: t(action.labelKey),
      variant: action.variant,
      onClick: () => onCommand(action.command),
    })),
    ...additionalActions,
  ];
  const enabledButtons = buttons.filter((button) => disabled !== true && button.disabled !== true);
  const confirm = useCallback(
    (index: number) => {
      enabledButtons.at(index)?.onClick();
    },
    [enabledButtons],
  );
  const { focusedIndex, focusSegment } = useDialogNav({
    open,
    itemCount: enabledButtons.length,
    onConfirm: confirm,
    onBack: onBack ?? (() => undefined),
  });

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {buttons.map((action) => (
        <Button
          key={action.id}
          type="button"
          variant={action.variant ?? 'outline'}
          disabled={disabled === true || action.disabled === true}
          aria-keyshortcuts={action.shortcut}
          className={cn(
            NO_FOCUS_RING,
            open && enabledButtons[focusedIndex]?.id === action.id && RING,
            buttonClassName,
          )}
          onClick={action.onClick}
          onFocus={() => {
            const index = enabledButtons.findIndex((button) => button.id === action.id);
            if (index >= 0) {
              focusSegment(index);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === ' ') {
              event.stopPropagation();
            }
          }}
        >
          {action.label}
          {action.shortcut !== undefined && (
            <Kbd aria-hidden="true" className="[@media(any-pointer:coarse)]:hidden">
              {action.shortcut}
            </Kbd>
          )}
        </Button>
      ))}
      {trailing}
    </div>
  );
}
