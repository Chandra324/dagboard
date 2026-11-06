// The preview of a dagboard from outside the app, which runs in its sandbox
import UntrustedPreviewPage from '@microquant/ui-core/core/bundles/untrusted/UntrustedPreviewPage.tsx';
import { useParams } from '@tanstack/react-router';

export default function PreviewRoute() {
  const { dashboardId } = useParams({ strict: false }) as { dashboardId: string };
  return <UntrustedPreviewPage dashboardId={dashboardId} />;
}
