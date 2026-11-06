import { t } from '@microquant/model/core/i18n/locale';
import { useEffect, useRef } from 'react';
import Panel from '@microquant/ui-kit/core/common/resizable-panels/Panel.tsx';
import { CANCEL_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

import { BrickConsole, type ConsoleLog } from './BrickConsole.tsx';

/**
 * The brick page's console, which scrolls to its newest line as lines come, with Clear console in
 * its header. A click on an error's line goes to it in the code, through `onGoTo`.
 */
export function ConsolePanel({
  logs,
  isRunning,
  onClear,
  onGoTo,
}: {
  logs: ConsoleLog[];
  isRunning: boolean;
  onClear: () => void;
  onGoTo: (line: number, column: number) => void;
}) {
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scrollToBottom = () => {
      scrollAreaRef.current?.scrollTo({
        top: scrollAreaRef.current?.scrollHeight,
        behavior: 'smooth',
      });
    };
    const timeout = setTimeout(scrollToBottom, 0);

    return () => clearTimeout(timeout);
  }, [logs]);

  return (
    <Panel
      order={7}
      ref={scrollAreaRef}
      panelId="console-panel"
      withCard
      withScrollArea
      title={t('Console')}
      cardProps={{ withBorder: true }}
      panelActions={[
        {
          btnType: 'action-icon',
          tooltip: t('Clear console'),
          icon: CANCEL_ICON,
          onClick: onClear,
          disabled: logs.length === 0,
          label: t('Clear console'),
          type: 'object',
        },
      ]}
    >
      <BrickConsole logs={logs} isRunning={isRunning} onGoTo={onGoTo} />
    </Panel>
  );
}
