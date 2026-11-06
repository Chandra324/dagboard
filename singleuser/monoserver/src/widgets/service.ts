// The Widgets methods over the workspace's installed widget packages, the sources the
// user lets them come from, with installing a package from one by its name, the only way the
// user installs one, after checking it without installing it, so the user sees the scan of
// its code first, the publishers the user allows packages from, and the
// workspace's own widgets, which the assistant's operations make, check and read, for the
// port router. They're the single-user edition's own, `singleuser.Widgets/<Method>`, with no
// gateway method or proto (@microquant/contracts/widget-packages).

import { Code, RpcError } from '@microquant/contracts/rpc';
import {
  ADD_ALLOWED_PUBLISHER, ADD_PACKAGE_SOURCE, CHECK_FROM_SOURCE, CREATE_WIDGET, GET_WIDGET, INSTALL_FROM_SOURCE, LIST_ALLOWED_PUBLISHERS, LIST_PACKAGE_SOURCES,
  LIST_WIDGETS, REMOVE_ALLOWED_PUBLISHER, REMOVE_PACKAGE_SOURCE, REMOVE_WIDGET, sha256Hex, VALIDATE_WIDGET, type AddAllowedPublisherRequest,
  type CheckedPackage, type InstalledWidget, type ListAllowedPublishersResponse, type ListPackageSourcesResponse, type ListWidgetsResponse,
  type PackageSpec, type ValidateWidgetResponse, type WidgetDraft,
} from '@microquant/contracts/widget-packages';
import type { ManifestSetting, ManifestSlot } from '@microquant/contracts/widgets';
import type { PortMethods } from '../bundles/service.ts';
import type { InstalledWidgets } from './installed.ts';
import type { PackageSources } from './sources.ts';

export class WidgetService {
  private readonly widgets: InstalledWidgets;
  private readonly sources: PackageSources;

  constructor(widgets: InstalledWidgets, sources: PackageSources) {
    this.widgets = widgets;
    this.sources = sources;
  }

  methods(): PortMethods {
    return {
      [LIST_WIDGETS]: async (): Promise<ListWidgetsResponse> => ({ widgets: await this.widgets.list() }),
      [REMOVE_WIDGET]: async (body) => {
        const { name } = fields(body, 'RemoveWidgetRequest');
        if (typeof name !== 'string' || name === '') {
          throw invalid("name must be an installed package's name");
        }
        await this.widgets.remove(name);
        return {};
      },
      [LIST_PACKAGE_SOURCES]: async (): Promise<ListPackageSourcesResponse> => ({ sources: await this.sources.list() }),
      [ADD_PACKAGE_SOURCE]: (body) => {
        const { kind, url } = fields(body, 'AddPackageSourceRequest');
        if (kind !== 'npm' || typeof url !== 'string') {
          throw invalid('kind must be "npm", and url the registry\'s');
        }
        return this.sources.add({ kind, url });
      },
      [REMOVE_PACKAGE_SOURCE]: async (body) => {
        const { url } = fields(body, 'RemovePackageSourceRequest');
        if (typeof url !== 'string' || url === '') {
          throw invalid("url must be a source's");
        }
        await this.sources.remove(url);
        return {};
      },
      [INSTALL_FROM_SOURCE]: async (body): Promise<InstalledWidget> => {
        const { source, spec } = sourceRequestOf(body, 'InstallFromSourceRequest');
        const { sha256 } = fields(body, 'InstallFromSourceRequest');
        if (sha256 !== undefined && (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256))) {
          throw invalid("sha256, if any, must be a package file's SHA-256, in lower-case hex");
        }
        const downloaded = await this.sources.download(source, spec);
        // The file the user checked, which the registry may not give again
        if (sha256 !== undefined && (await sha256Hex(downloaded.file)) !== sha256) {
          throw new RpcError(
            Code.FAILED_PRECONDITION,
            `${downloaded.name} ${downloaded.version} isn't the package that was checked: its file's SHA-256 changed since. Check it again.`,
          );
        }
        return this.widgets.install(downloaded.file, downloaded.source, downloaded);
      },
      [CHECK_FROM_SOURCE]: async (body): Promise<CheckedPackage> => {
        const { source, spec } = sourceRequestOf(body, 'CheckFromSourceRequest');
        const downloaded = await this.sources.download(source, spec);
        const { pin, pkg } = await this.widgets.check(downloaded.file, downloaded.source, downloaded);
        const { ref, registry, provenance } = downloaded;
        return { pin, pkg, ref, registry, ...(provenance !== undefined && { provenance }) };
      },
      [LIST_ALLOWED_PUBLISHERS]: async (): Promise<ListAllowedPublishersResponse> => ({ publishers: await this.sources.listPublishers() }),
      [ADD_ALLOWED_PUBLISHER]: (body) => this.sources.addPublisher(publisherOf(body, 'AddAllowedPublisherRequest')),
      [REMOVE_ALLOWED_PUBLISHER]: async (body) => {
        await this.sources.removePublisher(publisherOf(body, 'RemoveAllowedPublisherRequest'));
        return {};
      },
      [CREATE_WIDGET]: (body) => this.widgets.create(draftOf(body)),
      [VALIDATE_WIDGET]: async (body): Promise<ValidateWidgetResponse> => ({ problems: await this.widgets.problems(draftOf(body)) }),
      [GET_WIDGET]: (body) => {
        const { type } = fields(body, 'GetWidgetRequest');
        if (typeof type !== 'string' || type === '') {
          throw invalid("type must be an installed widget's type");
        }
        return this.widgets.get(type);
      },
    };
  }
}

// A request for a package from a source, checked for its fields' types: the source and the package
function sourceRequestOf(body: unknown, what: string): { source: string; spec: PackageSpec } {
  const { source, name, version } = fields(body, what);
  if (typeof source !== 'string' || typeof name !== 'string' || (version !== undefined && typeof version !== 'string')) {
    throw invalid("source must be a source's URL, name a package's, and version, if any, an exact version");
  }
  return { source, spec: { name, ...(version !== undefined && { version }) } };
}

// A WidgetDraft, checked for its fields' types: what its values are, created.ts checks
function draftOf(body: unknown): WidgetDraft {
  const { kind, type, description, inputs, outputs, settings, layout, script, stylesheet } = fields(body, 'WidgetDraft');
  const list = (value: unknown) => Array.isArray(value) && value.every((item) => item !== null && typeof item === 'object' && !Array.isArray(item));
  const size = layout as { w?: unknown; h?: unknown } | undefined;
  if ((kind !== 'input' && kind !== 'visualization') || typeof type !== 'string' || typeof description !== 'string' || !list(inputs)
    || !list(outputs) || !list(settings) || typeof script !== 'string' || (stylesheet !== undefined && typeof stylesheet !== 'string')
    || (size !== undefined && (size === null || typeof size !== 'object' || typeof size.w !== 'number' || typeof size.h !== 'number'))) {
    throw invalid('a widget draft must be {kind: "input" or "visualization", type, description, inputs, outputs, settings, layout?: {w, h}, script, stylesheet?}');
  }
  return {
    kind, type, description, inputs: inputs as ManifestSlot[], outputs: outputs as ManifestSlot[], settings: settings as ManifestSetting[],
    ...(size !== undefined && { layout: { w: size.w as number, h: size.h as number } }), script, ...(stylesheet !== undefined && { stylesheet }),
  };
}

function fields(body: unknown, what: string): Record<string, unknown> {
  if (body === null || body === undefined) {
    return {};
  }
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw invalid(`${what} must be an object`);
  }
  return body as Record<string, unknown>;
}

// An allowed publisher's request: its channel and its name
function publisherOf(body: unknown, what: string): AddAllowedPublisherRequest {
  const { channel, publisher } = fields(body, what);
  if (channel !== 'npm' || typeof publisher !== 'string') {
    throw invalid('channel must be "npm", and publisher an npm scope or user\'s name');
  }
  return { channel, publisher };
}

const invalid = (message: string) => new RpcError(Code.INVALID_ARGUMENT, message);
