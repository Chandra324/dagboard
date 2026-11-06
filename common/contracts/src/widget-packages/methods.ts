// The single-user edition's Widgets methods, each named by its request and what it answers.

const SERVICE = 'singleuser.Widgets';

/** ListWidgetsRequest → ListWidgetsResponse. */
export const LIST_WIDGETS = `${SERVICE}/List`;
/** RemoveWidgetRequest → {}. */
export const REMOVE_WIDGET = `${SERVICE}/Remove`;
/** ListPackageSourcesRequest → ListPackageSourcesResponse. */
export const LIST_PACKAGE_SOURCES = `${SERVICE}/ListSources`;
/** AddPackageSourceRequest → PackageSource. */
export const ADD_PACKAGE_SOURCE = `${SERVICE}/AddSource`;
/** RemovePackageSourceRequest → {}. */
export const REMOVE_PACKAGE_SOURCE = `${SERVICE}/RemoveSource`;
/** InstallFromSourceRequest → InstalledWidget. */
export const INSTALL_FROM_SOURCE = `${SERVICE}/InstallFromSource`;
/** CheckFromSourceRequest → CheckedPackage. */
export const CHECK_FROM_SOURCE = `${SERVICE}/CheckFromSource`;
/** ListAllowedPublishersRequest → ListAllowedPublishersResponse. */
export const LIST_ALLOWED_PUBLISHERS = `${SERVICE}/ListPublishers`;
/** AddAllowedPublisherRequest → AllowedPublisher. */
export const ADD_ALLOWED_PUBLISHER = `${SERVICE}/AddPublisher`;
/** RemoveAllowedPublisherRequest → {}. */
export const REMOVE_ALLOWED_PUBLISHER = `${SERVICE}/RemovePublisher`;
/** WidgetDraft → CreateWidgetResponse. */
export const CREATE_WIDGET = `${SERVICE}/Create`;
/** WidgetDraft → ValidateWidgetResponse. */
export const VALIDATE_WIDGET = `${SERVICE}/Validate`;
/** GetWidgetRequest → InstalledWidget. */
export const GET_WIDGET = `${SERVICE}/Get`;
