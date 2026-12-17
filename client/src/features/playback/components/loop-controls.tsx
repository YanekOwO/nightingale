import { useLoopControls } from '@/features/playback/hooks/use-loop-controls';
import { Button } from '@/shared/components/ui/button';

import { ShortcutKeys } from './playback-hud-setting';

export function LoopControls({ showShortcuts }: { showShortcuts: boolean }) {
  const { status, actions } = useLoopControls();

  return (
    <div data-playback-loop className="flex flex-wrap items-center gap-1 text-white/70">
      {actions.map((action) => (
        <Button
          key={action.id}
          type="button"
          variant="ghost"
          disabled={action.disabled}
          aria-keyshortcuts={action.shortcut}
          onClick={action.onClick}
          className="[@media(any-pointer:coarse)]:min-h-11"
        >
          {action.label}
          {showShortcuts && action.shortcut !== undefined && (
            <span aria-hidden="true">
              <ShortcutKeys keys={[action.shortcut]} />
            </span>
          )}
        </Button>
      ))}
      <output className="basis-full text-xs tabular-nums" aria-live="polite">
        {status}
      </output>
    </div>
  );
}
