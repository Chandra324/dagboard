// The tab's sign that a local AI app is connected: while the relay of
// dagboard.ai's MCP server has the tab, the call panel of the AI client's frame (mcp-app/CallPanel.tsx)
// shows at the bottom right, headed with the connection and its Disconnect, which turns the
// setting off, with the calls the app made, and the writes to confirm.
import { t } from '@microquant/model/core/i18n/locale';
import { Button } from '@mantine/core';
import { CallPanel } from '../mcp-app/CallPanel.tsx';
import type { LocalAi } from './local-ai.ts';
import { useRelayState } from './relay-connection.ts';

/** What the panel calls the AI app, which the relay doesn't name. */
const aiApp = () => t('Your AI app');

export function LocalAiPanel({ localAi: { connection, calls, settings } }: { localAi: LocalAi }) {
  // A drop stops the calls, and their prompts with them
  if (useRelayState(connection).state !== 'connected') {
    return null;
  }
  return (
    <CallPanel
      calls={calls}
      host={aiApp()}
      corner="right"
      title={t('AI app connected')}
      actions={
        <Button size="compact-xs" variant="subtle" onClick={() => settings.set({ on: false })}>
          {t('Disconnect')}
        </Button>
      }
    />
  );
}
