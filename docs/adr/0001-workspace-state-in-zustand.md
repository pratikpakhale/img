# Workspace state lives in one store

The workspace is one thing — the sources, the images, the selection, the mode and the output config all constrain each other. Cropping needs the selection and the mode; removing an image has to prune the selection and stand a crop down; an export has to be refused mid-intake. Split across component state, each of those becomes an effect that fires after the fact, and the pairs drift.

It is one Zustand store instead (`src/lib/workspace/store.ts`), and its actions are events rather than setters: `remove` prunes the selection, leaves cropping, and records an undo in the same transition. Every action that edits guards itself against `mode`, so there is one place to read what is and is not allowed while the app is busy.

## Consequences

Components subscribe to slices and hold no workspace state of their own. Logic that can be pure is not in the store either — the grid's operations, the geometry, the planning and the resize maths are plain functions in `src/lib/img/`, tested directly. The store's job is to sequence them and to own the mode.
