import { t } from '@microquant/model/core/i18n/locale';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Group, Input, Stack, Text } from '@mantine/core';
import type { WidgetPackage } from '@microquant/contracts/widgets';
import type {
  WidgetConfig,
  WidgetProps,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import {
  fromFrameOutputs,
  toFrameSettings,
  toFrameValues,
} from '@microquant/model/dashboards/utils/converters/frame-value-converter';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import {
  createFrameHost,
  type FrameHost,
  type StopReason,
} from '@microquant/widget-sdk/host.ts';
import {
  PROTOCOL_VERSION,
  type FrameProps,
  type JsonValue,
} from '@microquant/widget-sdk/protocol.ts';

import { useShellSlotsIfAny } from '../../../core/layouts/main-layout/ShellSlots.tsx';
import { GeneralLogger } from '../../../core/logging/utils/logger.ts';
import { useFrameTheme } from './frame-theme.ts';

/** An input's frame's height until its widget posts its content's: one line, as a text field's. */
const INPUT_FRAME_HEIGHT = 36;

/** The tallest an input's frame grows. */
const INPUT_FRAME_MAX_HEIGHT = 600;

/**
 * Why a widget stopped, in the app's language: the app's own reasons translated, and a widget's
 * own message as it wrote it.
 */
export function stopText(why: StopReason): string {
  switch (why.kind) {
    case 'not-started':
      return t("The widget didn't start");
    case 'version':
      return t(
        "The widget speaks version {version} of the frame's messages, and this app speaks {app}",
        { version: String(why.version), app: String(PROTOCOL_VERSION) }
      );
    case 'left-frame':
      return t('The widget left its frame, so it was stopped');
    case 'no-frame':
      return t("The widget's frame didn't open");
    case 'script-failed':
      return t("The widget's script failed");
    case 'code-failed':
      return t("The widget's code failed");
    case 'script-not-loaded':
      return t("The widget's script didn't load");
    case 'failed':
      return why.message || t('The widget failed');
  }
}

type WidgetFrameProps = WidgetProps<WidgetConfig> & {
  pkg: WidgetPackage;
  config: WidgetConfig;
};

/**
 * An outside widget, in its sandboxed frame, with `@microquant/widget-sdk`'s host. It
 * gives the widget only its own slot: its label and flags, its settings as the dagboard saves them,
 * and its inputs' and outputs' values in the wire format, with the app's theme and its box's size.
 * The outputs it sends back are converted by their types and given to `onWidgetUpdate` as a built-in
 * widget gives them; one that doesn't fit is refused. A visualization fills its box, and an input
 * takes the height of its content. A widget that fails or leaves its frame is stopped, and says why.
 */
export function WidgetFrame({
  pkg,
  config,
  label,
  disabled,
  required,
  settings,
  inputs,
  outputs,
  onWidgetUpdate,
}: WidgetFrameProps) {
  const src = useShellSlotsIfAny().widgetFrame;
  const box = useRef<HTMLDivElement>(null);
  const host = useRef<FrameHost | undefined>(undefined);
  const [stopped, setStopped] = useState<StopReason>();
  // Each Restart frames the widget anew
  const [run, setRun] = useState(0);
  const [height, setHeight] = useState(INPUT_FRAME_HEIGHT);
  const theme = useFrameTheme(box);
  const isInput = config.kind === 'input';
  // What the frame's updates are merged over, and given to
  const latest = useRef({ outputs, onWidgetUpdate });
  latest.current = { outputs, onWidgetUpdate };

  useEffect(() => {
    if (src === undefined || box.current === null) {
      return;
    }
    const frameHost = createFrameHost(box.current, {
      src,
      title: config.subType,
      script: pkg.script,
      stylesheet: pkg.stylesheet,
      onUpdate: (sent) => {
        try {
          const values = fromFrameOutputs(config.outputs, sent);
          latest.current.onWidgetUpdate({
            ...latest.current.outputs,
            ...values,
          } as WidgetFrameProps['outputs']);
        } catch (err) {
          GeneralLogger().warn(
            `${config.subType}'s update was refused: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      },
      onHeight: isInput
        ? (posted) =>
            setHeight(Math.min(Math.max(posted, 1), INPUT_FRAME_MAX_HEIGHT))
        : undefined,
      onStop: (_reason, why) => setStopped(why),
    });
    host.current = frameHost;
    return () => {
      frameHost.dispose();
      host.current = undefined;
    };
  }, [src, pkg, config, isInput, run]);

  useEffect(() => {
    host.current?.setTheme(theme);
  }, [theme, run]);

  const props = useMemo<FrameProps>(
    () => ({
      label,
      disabled,
      required,
      settings: toFrameSettings(settings) as Record<string, JsonValue>,
      inputs: toFrameValues(config.inputs, inputs),
      outputs: toFrameValues(config.outputs, outputs),
    }),
    [label, disabled, required, settings, inputs, outputs, config]
  );
  // The props are new objects on each render of the widget's frame, so only a change is posted
  const posted = useRef<string>(undefined);
  useEffect(() => {
    const json = `${run} ${JSON.stringify(props)}`;
    if (json !== posted.current) {
      posted.current = json;
      host.current?.setProps(props);
    }
  }, [props, run]);

  useEffect(() => {
    const element = box.current;
    if (element === null || typeof ResizeObserver !== 'function') {
      return;
    }
    const observer = new ResizeObserver(() =>
      host.current?.setSize({
        width: element.clientWidth,
        height: element.clientHeight,
      })
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [run]);

  if (src === undefined || stopped !== undefined) {
    const notice = (
      <Stack
        align="center"
        justify="center"
        gap={2}
        h="100%"
        p="xs"
        style={{
          border: '1px dashed var(--mantine-color-default-border)',
          borderRadius: 'var(--mantine-radius-sm)',
        }}
      >
        <Group gap={6} wrap="nowrap">
          <CustomIcon icon="tabler:alert-triangle" size="sm" />
          <Text size="sm" fw={500}>
            {config.subType}
          </Text>
        </Group>
        <Text size="xs" c="dimmed" ta="center">
          {src === undefined
            ? t("Outside widgets can't run in this app.")
            : stopped && stopText(stopped)}
        </Text>
        {src !== undefined && (
          <Button
            size="compact-xs"
            variant="subtle"
            onClick={() => {
              setStopped(undefined);
              setRun((n) => n + 1);
            }}
          >
            {t('Restart')}
          </Button>
        )}
      </Stack>
    );
    return isInput ? (
      <Input.Wrapper label={label}>{notice}</Input.Wrapper>
    ) : (
      notice
    );
  }

  return (
    <Box
      ref={box}
      data-widget-frame={config.subType}
      style={{
        width: '100%',
        height: isInput ? `${height}px` : '100%',
        colorScheme: theme.colorScheme,
      }}
    />
  );
}
