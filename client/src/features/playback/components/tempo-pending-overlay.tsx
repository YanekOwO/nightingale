import type { PlaybackCommand } from '@/bridge/playback-status';
import { PlaybackActionButtons } from '@/features/playback/components/playback-action-buttons';
import type { PlaybackAction } from '@/features/playback/lib/playback-actions';
import { t, useTranslation } from '@/i18n';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/components/ui/alert-dialog';
import { Spinner } from '@/shared/components/ui/spinner';

type TempoPendingOverlayProps = {
  open: boolean;
  exitAction: PlaybackAction;
  onCommand: (command: PlaybackCommand) => void;
};

export function TempoPendingOverlay({ open, exitAction, onCommand }: TempoPendingOverlayProps) {
  useTranslation();

  return (
    <AlertDialog open={open}>
      <AlertDialogContent onEscapeKeyDown={(event) => event.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Spinner className="size-4 motion-reduce:animate-none" />
            {t('playback.tempo.preparing')}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('playback.tempo.preparingDescription')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <PlaybackActionButtons
            actions={[exitAction]}
            onCommand={onCommand}
            open={open}
            onBack={() => onCommand('exit')}
          />
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
