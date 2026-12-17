import { AudioLinesIcon } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router';

import { useMenuFocus } from '@/features/menu/providers/menu-focus-context';
import { t, useTranslation } from '@/i18n';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/shared/components/ui/sidebar';
import { cn } from '@/shared/utils/cn';

type MonitorLinkProps = {
  focusedSidebarIndex: number;
  registerCallback: (callback: (() => void) | null) => void;
};

export function MonitorLink({ focusedSidebarIndex, registerCallback }: MonitorLinkProps) {
  useTranslation();
  const { focus } = useMenuFocus();
  const navigate = useNavigate();
  const openMonitor = useCallback(() => {
    void navigate('/monitor');
  }, [navigate]);

  useEffect(() => {
    registerCallback(openMonitor);
    return () => registerCallback(null);
  }, [openMonitor, registerCallback]);

  const focused =
    focus.active && focus.panel === 'sidebar' && focus.sidebarIndex === focusedSidebarIndex;

  return (
    <SidebarMenu className="px-2">
      <SidebarMenuItem>
        <SidebarMenuButton
          onClick={openMonitor}
          data-sidebar-nav-index={focusedSidebarIndex}
          className={cn(
            'h-10 border border-sidebar-border bg-sidebar-accent/50 font-medium',
            focused && 'ring-2 ring-primary',
          )}
        >
          <AudioLinesIcon />
          {t('monitor.title')}
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
