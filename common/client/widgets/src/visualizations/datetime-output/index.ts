import type { WidgetModule } from '../../WidgetModule.ts';
import config from './config.ts';

export default {
  config,
  load: () => import('./widget.tsx'),
} satisfies WidgetModule;
