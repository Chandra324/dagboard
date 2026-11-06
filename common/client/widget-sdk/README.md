# widget-sdk

The frame that outside widgets run in, and the SDK their packages bundle, as the `@microquant/widget-sdk` workspace package. An outside widget is a widget package ([contracts](../../contracts/README.md#widget-packages)): a `widget.json` whose widget is a config as data, with a script and an optional stylesheet. The app draws it in a sandboxed frame, gives it only its own slot, and takes back its outputs. Built-in widgets stay in the app's page.

| Path | What |
|---|---|
| `src/protocol.ts` | The messages between the host and the widget, their guards, `PROTOCOL_VERSION` and `FRAME_SANDBOX` |
| `src/frame-document.ts` | The frame's file, `FRAME_FILE` (`widget-frame.html`): its document, `FRAME_DOCUMENT`, with its inline bootstrap, its CSP, `FRAME_POLICY`, and the headers it goes with, `FRAME_HEADERS` |
| `src/host.ts` | `createFrameHost()`, which frames a package in a container, with no UI library: ui-core's `WidgetFrame` and the harness use it |
| `src/connect.ts`, `src/theme.ts`, `src/values.ts` | The SDK, which a package's script imports from `@microquant/widget-sdk`: `connect()`, the theme's CSS variables, and scalars in the wire format |
| `src/scan.ts` | `scanWidgetFile()`, the static checks of an outside widget's script and stylesheet, with code-scan.json's rules, given a parser such as acorn's: the single-user monoserver's code review and the extensions registry's checks run it |
| `build/package.ts` | Builds a package's folder into the files the app frames, packs them into the file an app installs, and writes them into a dagboard repo |
| `harness/` | A page that frames a built package on this machine, as the app does |
| `examples/text-input/` | Text Input rebuilt as an outside package, with the SDK and no UI library |

## The frame

- **Sandboxed.** The host adds an iframe with `sandbox="allow-scripts"` and no `allow-same-origin`, so the frame's origin is opaque (`null`), with no referrer. Its document is the app's own `widget-frame.html`, which the edition serves at its base: the single-user app's `vite/widget-frame.ts`, and ui-core's `widgetFrame` slot names its URL.
- **Its own headers.** The edition sends `FRAME_HEADERS` with the file, over the cross-origin isolation headers its other files get, so a cross-origin isolated page can frame it. Its CORP is `cross-origin`: under the page's COEP, Firefox checks the frame's CORP against the frame's opaque origin, and refuses it with `same-origin`. Its CSP, `FRAME_POLICY`: `default-src 'none'; script-src '<the bootstrap's hash>' blob:; style-src 'unsafe-inline' blob:; img-src data: blob:; font-src data: blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`. With no `connect-src`, nothing in the frame or its workers can fetch, open a socket, open an event stream or send a beacon; images and fonts come only from `data:` and `blob:` URLs; it can't frame anything or submit a form; and only the app's own pages may frame it.
- **The bootstrap**, inline in the document and allowed by its hash, waits for one `load` message from the parent window with one port. It leaves the port on the window for the widget's script (`PORT_GLOBAL`), and runs the package's stylesheet and script from `blob:` URLs: a script from the app's origin would be a cross-origin load from the opaque one, which the app's files' `Cross-Origin-Resource-Policy: same-origin` refuses. It then stops listening, so a later `load` does nothing, and forwards the frame's uncaught errors to the host.
- **The host** posts `load` once the frame's document has loaded, and speaks only on the port from then on, so no other window can speak for the widget or read its slot. A second `load` event means the frame navigated away from the app's document: the host stops the widget, since the new document could be anyone's. So does a widget that isn't ready in 15 s, one that speaks another protocol version, and one that posts `error`. A stopped widget's frame is removed.

## The messages

All of them are plain JSON. The host posts `{type: 'microquant:widget-load', protocol, script, stylesheet?}` to the frame's window with the port; everything else goes over the port.

| From | Message | What |
|---|---|---|
| Widget | `ready {protocol}` | It's listening. The host then posts the latest `theme`, `size` and `props`, in that order |
| Host | `props {props}` | The widget's own slot: its `label`, `disabled` and `required`, its `settings` as the dagboard saves them, and its `inputs` and `outputs` by name, in the wire format's JSON (`{scalar: {string: 'AAPL'}}`) |
| Host | `theme {theme}` | The app's colour scheme, its text, dimmed, background, border, primary and error colours, the charts' palette, the fonts, the font size and the radius |
| Host | `size {size}` | The widget's box, in CSS pixels |
| Widget | `update {outputs}` | Its outputs by name, in the wire format. ui-core reads each by its output's type, as a built-in widget's `onWidgetUpdate` gives them, and refuses an update with a name the widget doesn't declare or a value of another type |
| Widget | `height {height}` | Its content's height, which an input's frame takes, up to 600 px |
| Widget | `error {message}` | It failed: the host stops it, and the app shows the message with Restart |

## Writing a widget

A package's folder holds `widget.json`, its stylesheet if it names one, and `src/index.ts`. `connect()` gives the widget its state each time the host changes it, once it has its props:

```ts
import { connect, scalarOf, wire } from '@microquant/widget-sdk';

const field = document.body.appendChild(document.createElement('input'));
const widget = connect(({ label, disabled, outputs }) => {
  field.ariaLabel = label;
  field.disabled = disabled;
  field.value = String(scalarOf(outputs['']) ?? '');
});
field.addEventListener('change', () => widget.update({ '': wire.str(field.value) }));
```

- **Values:** `wire.str()`, `int()`, `float()`, `bool()`, `datetime()` and `none()` write scalars in the wire format, and `scalarOf()` reads one back. Tables, maps and bytes keep the wire format's own shape.
- **The theme** is on the frame's document as CSS variables, which `widget.css` can use: `--mq-color-text`, `-dimmed`, `-background`, `-border`, `-primary` and `-error`, `--mq-palette-0` and on, `--mq-font-family`, `--mq-font-family-monospace`, `--mq-font-size` and `--mq-radius`, with `color-scheme` and `data-mq-color-scheme` set to `light` or `dark`.
- **A `CSS` setting** (`CSS_SETTING`) is applied to the frame as a style element, as the default widgets' frames apply theirs.
- **Building:** `node --experimental-strip-types build/package.ts <folder> [--out <dir>] [--repo <repo>] [--minify]` bundles `src/index.ts` and what it imports, the SDK included, into the manifest's script, one classic script with no imports, unminified, and copies the stylesheet and `widget.json` into `<folder>/dist/` by default. It also packs them into the package file, `<name>-<version>.tgz` there, which its author publishes to a registry such as npm's, where the app's Settings install it by its name, never as a file ([contracts](../../contracts/README.md#package-files)). It fails on a `widget.json` that isn't valid. `npm run build:example --workspace @microquant/widget-sdk` builds the example.
  - The build sets `process.env.NODE_ENV` to `production`, since the frame has no `process`, so a UI library such as React takes its production build.
  - `--minify` minifies the script, for packages whose sources are kept elsewhere, such as microQuant's extensions in its catalogue. A package for a dagboard repo stays unminified (below).

## Publishing in a dagboard repo

The single-user app takes an outside widget as readable code in a dagboard repo or shared folder, beside the dagboards that use it, rather than as a package file.
- **Write it:** `node --experimental-strip-types build/package.ts <folder> --repo <repo>` builds the package and writes it into the repo's `widgets/<type>/`: its `widget.json`, the script and stylesheet it names, and a copy of the package's `src/`. Commit that folder with the dagboards.
- **The folder** is named after the widget's type, `widget.subType`, as a dagboard's file is after its title, so a repo holds one widget of each type ([contracts](../../contracts/README.md#package-files)'s `widgetFolder()`).
- **What runs is what people read.** The frame runs the script as it is in the repo, and the app's scan checks that file, so the build doesn't minify it. Keep it readable: minified or obfuscated code and long encoded literals are flagged as unreadable, as are network calls and text run as code, which the frame refuses anyway.
- **`src/`** is for people to read beside the script. The app doesn't build or run it.
- **A widget kept in the repo itself**, with its `widget.json` and `src/` in `widgets/<type>/`, builds in place: `build/package.ts <repo>/widgets/<type> --out <dir outside the repo> --repo <repo>`, so the package file stays out of the repo.
- **A script or stylesheet the manifest no longer names** stays in the folder until you delete it.

## The harness

`npm run harness --workspace @microquant/widget-sdk -- <built package folder> [--port 5180]`, with the folder relative to where npm runs, serves a page on `127.0.0.1` that frames the package with the app's host, in the frame's document under its CSP, on a cross-origin isolated page, as the app does. Its controls give the widget its label and flags, each slot's value in the wire format, its settings, the light or dark theme and its box's width and height, which Apply posts. An update becomes the widget's outputs, as in the app, and the log shows everything the widget posts, and an output the app would refuse. Reload reads the package's files again, so a rebuilt package needs no restart. For the example, from the repo root: `npm run build:example --workspace @microquant/widget-sdk`, then `npm run harness --workspace @microquant/widget-sdk -- common/client/widget-sdk/examples/text-input/dist`.

## What the frame doesn't stop

- **Navigating its own frame.** A widget can navigate the frame once, to any URL: the host then stops it and removes the frame, but the request is made.
- **WebRTC.** CSP doesn't cover it, so a widget could reach a peer through a STUN or TURN server.
- **The page's thread.** Whether a sandboxed frame's script runs in the page's process depends on the browser, so a busy widget may slow the page.

## Tests

`npm test --workspace @microquant/widget-sdk`, in Node and jsdom: the bootstrap's hash and the policy's directives; the messages' guards; the values; the host's frame, its `load` with the port, the latest props, theme and size once the widget is ready, updates only after it, the stops for a navigation, a timeout, another protocol and an error, and `dispose`; `connect()` outside a frame, its state, the theme's variables, the `CSS` setting and the updates it posts; the example's manifest, its build as one classic script, and the script run against a port; and the harness's frame document under the frame's policy, the package's files and nothing outside its folder, and its page, cross-origin isolated under a CSP. The single-user app's browser tests frame a probe and the example in the release, in Chromium, Firefox and WebKit (`singleuser/client/app/e2e/widget-frame.e2e.ts`).

## Rules

- **Imports:** only `@microquant/contracts` of the workspace packages (`widget-sdk-layers` in `npm run check:boundaries`), since packages bundle it and ui-core frames them with its host.
- **No network** in an outside widget: the policy has no `connect-src`, and the SDK fetches nothing.
