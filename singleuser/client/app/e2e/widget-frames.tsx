// The page that widget-frame.e2e.ts frames outside widgets on, which global-setup.ts
// adds to the release: ui-core's framedWidget with the app's frame file, in Mantine's theme, as a
// dagboard draws a widget. The test gives it the packages, each with its slot's label and outputs,
// and reads back what each widget's onWidgetUpdate gave.
import '@mantine/core/styles.css';
import { StrictMode, Suspense, useState } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import type { WidgetPackage } from '@microquant/contracts/widgets';
import { ShellSlotsProvider } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { framedWidget } from '@microquant/ui-core/dashboards/widgets/frame/framedWidget.tsx';
import { FRAME_FILE } from '@microquant/widget-sdk/frame-document.ts';
import { createRoot } from 'react-dom/client';

/** A widget to frame: its package, and its slot's label and outputs. */
export interface FramedSlot {
  pkg: WidgetPackage;
  label: string;
  outputs: Record<string, unknown>;
}

export interface WidgetFramesPage {
  /** Frames the widgets, each in a box of its own, `data-slot` its index. */
  frame(slots: FramedSlot[]): void;
  /** The outputs of each widget, as its last onWidgetUpdate gave them. */
  outputs: Record<string, unknown>[];
  /** Every onWidgetUpdate of each widget. */
  updates: Record<string, unknown>[][];
}

declare global {
  interface Window {
    widgetFrames: WidgetFramesPage;
  }
}

function Slot({ slot, index }: { slot: FramedSlot; index: number }) {
  const [widget] = useState(() => framedWidget(slot.pkg));
  const [outputs, setOutputs] = useState(slot.outputs);
  const { Component } = widget;
  const visualization = widget.config.kind === 'visualization';
  return (
    <div data-slot={index} style={{ width: 360, height: visualization ? 240 : undefined, padding: 8 }}>
      <Suspense>
        <Component
          label={slot.label}
          disabled={false}
          required={false}
          settings={{}}
          inputs={{}}
          outputs={outputs}
          onWidgetUpdate={(next) => {
            window.widgetFrames.outputs[index] = next;
            window.widgetFrames.updates[index]!.push(next);
            setOutputs(next);
          }}
        />
      </Suspense>
    </div>
  );
}

const root = createRoot(document.getElementById('root')!);

window.widgetFrames = {
  outputs: [],
  updates: [],
  frame(slots) {
    this.outputs = slots.map((slot) => slot.outputs);
    this.updates = slots.map(() => []);
    root.render(
      <StrictMode>
        <MantineProvider stylesTransform={emotionTransform}>
          <MantineEmotionProvider>
            <ShellSlotsProvider slots={{ widgetFrame: `${import.meta.env.BASE_URL}${FRAME_FILE}` }}>
              {slots.map((slot, index) => (
                <Slot key={index} slot={slot} index={index} />
              ))}
            </ShellSlotsProvider>
          </MantineEmotionProvider>
        </MantineProvider>
      </StrictMode>,
    );
  },
};
