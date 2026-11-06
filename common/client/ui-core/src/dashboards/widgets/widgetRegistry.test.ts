import { defaultWidgets as defaultWidgetModules } from '@microquant/widgets';
import { describe, expect, it } from 'vitest';

import { defaultWidgetRegistry, defaultWidgets } from './widgetRegistry.ts';

describe('the default widgets', () => {
  it("are @microquant/widgets' widgets, each with its component", () => {
    expect(defaultWidgets.map(({ config }) => config)).toEqual(
      defaultWidgetModules.map(({ config }) => config)
    );
    for (const { Component } of defaultWidgets) {
      expect(Component).toBeDefined();
    }
  });

  it('are found by their kind and type', () => {
    const textInput = defaultWidgetRegistry.get('input', 'Text Input')!;
    expect(textInput.config.kind).toBe('input');
    expect(defaultWidgetRegistry.get('visualization', 'Text Input')).toBe(
      undefined
    );
    expect(defaultWidgetRegistry.list('input')).toHaveLength(11);
    expect(defaultWidgetRegistry.list('visualization')).toHaveLength(31);
  });
});
