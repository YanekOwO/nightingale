import type { PlaybackCommand } from '@/bridge/playback-status';
import { PlaybackActionButtons } from '@/features/playback/components/playback-action-buttons';
import { useLoopControls } from '@/features/playback/hooks/use-loop-controls';
import type { PlaybackAction } from '@/features/playback/lib/playback-actions';
import { t } from '@/i18n';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/components/ui/alert-dialog';

type PauseOverlayProps = {
  open: boolean;
  actions: PlaybackAction[];
  onCommand: (command: PlaybackCommand) => void;
};

export const PauseOverlay = ({ open, actions, onCommand }: PauseOverlayProps) => {
  const onContinue = () => onCommand('resume');
  const loop = useLoopControls();

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-black/80" aria-hidden />}
      <AlertDialog open={open} onOpenChange={(value) => !value && onContinue()}>
        <AlertDialogContent
          style={{ animation: 'none' }}
          onEscapeKeyDown={(event) => event.preventDefault()}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t('playback.pauseOverlay.paused')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('playback.pauseOverlay.exitingNowWonAposTDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <output aria-live="polite" className="text-sm tabular-nums text-muted-foreground">
            {loop.status}
          </output>
          <AlertDialogFooter>
            <PlaybackActionButtons
              actions={actions}
              onCommand={onCommand}
              open={open}
              onBack={onContinue}
              additionalActions={loop.actions}
              className="w-full justify-end"
              buttonClassName="[@media(any-pointer:coarse)]:min-h-11"
            />
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
