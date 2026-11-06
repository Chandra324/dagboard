// The brick the route's loader found, or an empty id for a new one, which the sidebar's record of
// what was opened gets
import FunctionsPage from '@microquant/ui-core/functions/FunctionsPage.tsx';
import { useLoaderData } from '@tanstack/react-router';
import { useRecordOpened } from '../sidebar/recent.ts';

export default function BrickRoute() {
  const { functionId } = useLoaderData({ strict: false }) as { functionId: string };
  useRecordOpened('bricks', functionId === '' ? undefined : functionId);
  return <FunctionsPage functionId={functionId} />;
}
