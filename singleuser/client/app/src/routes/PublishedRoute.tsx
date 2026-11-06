// A published source's page, a git repo's under its URI: its dagboard or its brick, as the
// route's loader found it.
import BrickRoute from '@microquant/app-shell/routes/BrickRoute.tsx';
import DagboardRoute from '@microquant/app-shell/routes/DagboardRoute.tsx';
import { useLoaderData } from '@tanstack/react-router';

export default function PublishedRoute() {
  const { page } = useLoaderData({ strict: false }) as { page: 'dagboard' | 'brick' };
  return page === 'dagboard' ? <DagboardRoute /> : <BrickRoute />;
}
