# ui-kit

The components that studio and the single-user app share and that read no app state, as the `@microquant/ui-kit` workspace package: inputs, buttons, loaders, modals and panels, on React and Mantine. Studio imports it as [common/client's README](../README.md) describes.

| Folder in `src/` | What |
|---|---|
| `core/custom/` | The inputs and building blocks: buttons, icons, selects, number, date, colour, JSON and code inputs, the table creator, and the scalar-map and multimap inputs |
| `core/common/` | The common pieces: loaders, modals, the info indicator, resizable panels, and the form types and submit section |
| `core/icons/` | microQuant's own icons, the `mq` Iconify set, such as the Logic and Link Bricks': each edition adds it to its Iconify at start, so `CustomIcon` draws them by name |
| `core/i18n/` | `useT` and `useLocaleChoice`, which render a component again when the user's language, formats or time zone change |
| `core/hooks/`, `core/utils/` | The hooks and helpers they use, and the shared constants: icons, colours and the default app settings |
| `dashboards/types/` | The clamping props of the layout components: `CustomStack` and `CustomGroup` |
| `emotion.ts` | The `sx` and `styles` props of `@mantine/emotion` on every Mantine component |

## Imports

Every file is an entry point. Studio imports it by its path under `src/`, with no extension, as `@microquant/ui-kit/core/custom/CustomButton`; a workspace package names the extension, as `@microquant/ui-kit/core/custom/CustomButton.tsx`. The paths are the ones the files had under studio's `src/features/`, without `features/`. Inside the package, imports are relative and name their extension.

## Rules

- **No app state.** A component here reads nothing of the app: no Appearance, user settings or `useHighchartsTheme`, no router, react-query or backend, and none of studio's global stores. It gets what it shows through its props. A component that needs any of them belongs in ui-core.
  The one exception is the user's language, which a component's own text follows through `useT`.
- **Workspace packages:** it imports only `@microquant/model` and `@microquant/contracts` (`ui-kit-layers` in `npm run check:boundaries`).
- **UI libraries** are `peerDependencies`, which the edition installs: React, the Mantine packages, Emotion, Iconify, Monaco, chroma-js, mantine-react-table-open (a fork of mantine-react-table for Mantine 9), react-resizable-panels, react-virtuoso and zustand. The workspace installs them as dev dependencies at studio's versions, and `npm run check:studio-versions` keeps them there. `lodash-es` and `moment` are dependencies, as in model.
- **Lint:** the workspace's ESLint, with studio's conventions that the moved code follows: an unused argument starts with `_`, and `a && f()` and a default overwritten before it's read are allowed. There's no React hooks rule in the workspace yet.

## Tests

`src/render.test.tsx` renders a few components in a `MantineProvider` on jsdom, which checks the package's React setup. The components had no tests in studio.

`src/test-setup.ts` draws an Iconify icon given by name as the empty span Iconify draws while it loads, so no test loads one from Iconify's API.
A test that draws one by name, from a set added to Iconify, mocks `@iconify/react` with the real module, as `render.test.tsx` does.

## Run

From the repo root: `npm test --workspace @microquant/ui-kit`, or the whole workspace with `npm ci && npm run typecheck && npm run lint && npm test`.
