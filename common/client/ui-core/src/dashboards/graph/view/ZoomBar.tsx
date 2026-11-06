// Our own graph view's zoom bar: zoom out, the zoom, which its menu sets, zoom in and fit, then
// the view's own controls, and the minimap's toggle, where the view offers it.
import { t } from '@microquant/model/core/i18n/locale';
import { useEffect, useState } from 'react';
import { Menu } from '@mantine/core';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import type { Viewport } from './geometry.ts';
import classes from './graph-view.module.css';
import type { GraphControl } from './view-types.ts';

/** The zooms that the zoom bar's menu offers, besides Fit */
const ZOOMS = [0.5, 1, 2];

interface ZoomBarProps {
  getViewport: () => Viewport;
  /** Calls the listener with each viewport, as the view moves, until the returned call */
  subscribe: (listener: (viewport: Viewport) => void) => () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomTo: (zoom: number) => void;
  onFit: () => void;
  /** The view's own controls: one shows in the bar, and more in its ⋯ menu */
  controls: GraphControl[];
  /** The minimap's toggle, where the view offers the minimap */
  minimap?: { shown: boolean; onToggle: () => void };
}

export default function ZoomBar({
  getViewport,
  subscribe,
  onZoomIn,
  onZoomOut,
  onZoomTo,
  onFit,
  controls,
  minimap,
}: ZoomBarProps) {
  return (
    <div className={classes.bar} data-tour="graph-view-controls">
      <ControlButton label={t('Zoom out')} icon="tabler:minus" onClick={onZoomOut} />
      <ZoomLevel
        getViewport={getViewport}
        subscribe={subscribe}
        onZoom={onZoomTo}
        onFit={onFit}
      />
      <ControlButton label={t('Zoom in')} icon="tabler:plus" onClick={onZoomIn} />
      <ControlButton label={t('Fit view')} icon="tabler:focus-centered" onClick={onFit} />
      {(controls.length > 0 || minimap) && (
        <span className={classes.divider} aria-hidden />
      )}
      {controls.length === 1 && <ControlButton {...controls[0]!} />}
      {controls.length > 1 && <MoreControls controls={controls} />}
      {minimap && (
        <ControlButton
          label={minimap.shown ? t('Hide the minimap') : t('Show the minimap')}
          icon="tabler:map"
          active={minimap.shown}
          data-tour="graph-view-minimap-toggle"
          onClick={minimap.onToggle}
        />
      )}
    </div>
  );
}

/** One of the zoom bar's buttons: a small square one with an icon */
function ControlButton({
  label,
  title = label,
  icon,
  onClick,
  pressed,
  active,
  'data-tour': dataTour,
}: GraphControl & {
  /** Whether what it shows is shown, where its name says what a click does */
  active?: boolean;
}) {
  return (
    <button
      type="button"
      className={classes.control}
      title={title}
      aria-label={label}
      aria-pressed={pressed}
      data-active={active || undefined}
      data-tour={dataTour}
      onClick={onClick}
    >
      <CustomIcon icon={icon} />
    </button>
  );
}

/**
 * The zoom bar's zoom, in percent, which follows the view as it moves without rendering it, and
 * opens a menu that fits the graph or sets the zoom
 */
function ZoomLevel({
  getViewport,
  subscribe,
  onZoom,
  onFit,
}: {
  getViewport: () => Viewport;
  subscribe: (listener: (viewport: Viewport) => void) => () => void;
  onZoom: (zoom: number) => void;
  onFit: () => void;
}) {
  const percentOf = (viewport: Viewport) => Math.round(viewport.zoom * 100);
  const [percent, setPercent] = useState(() => percentOf(getViewport()));
  useEffect(() => {
    const follow = (viewport: Viewport) => setPercent(percentOf(viewport));
    follow(getViewport());
    return subscribe(follow);
  }, [getViewport, subscribe]);
  return (
    <Menu position="top-start" offset={6} shadow="md">
      <Menu.Target>
        <button
          type="button"
          className={classes.control}
          data-zoom
          title={t('Zoom')}
          aria-label={t('Zoom {percent}%', { percent })}
        >
          {percent}%
        </button>
      </Menu.Target>
      <Menu.Dropdown data-tour="graph-view-zoom-menu">
        <Menu.Item onClick={onFit}>{t('Fit')}</Menu.Item>
        {ZOOMS.map((zoom) => (
          <Menu.Item key={zoom} onClick={() => onZoom(zoom)}>
            {zoom * 100}%
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}

/**
 * The view's own controls, where it has more than one, in the zoom bar's ⋯ menu, each item saying
 * what a click does. A dot on ⋯ says that one of them is on, such as the editor's lock.
 */
function MoreControls({ controls }: { controls: GraphControl[] }) {
  return (
    <Menu position="top-start" offset={6} shadow="md">
      <Menu.Target>
        <button
          type="button"
          className={classes.control}
          title={t('More controls')}
          aria-label={t('More graph controls')}
          data-on={controls.some((control) => control.pressed) || undefined}
          data-tour="graph-view-more"
        >
          <CustomIcon icon="tabler:dots" />
        </button>
      </Menu.Target>
      <Menu.Dropdown>
        {controls.map((control) => (
          <Menu.Item
            key={control.label}
            leftSection={<CustomIcon icon={control.icon} size="sm" />}
            data-tour={control['data-tour']}
            onClick={control.onClick}
          >
            {control.title ?? control.label}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
