# Shared protos

The protos that both editions use, and their source of truth.
Every other proto is the multi-user edition's own, and imports these by bare file name.
The parts of enterprise protos that the single-user edition serves too are in `../subsets` ([README](../README.md#the-subsets)).
`../codegen/generate.mjs` generates the single-user edition's TypeScript and Python from them ([README](../README.md#code-from-the-shared-protos)).
A shared proto may import only another one here, or one of Google's well-known types: generate.mjs gives protoc no other folder.
Keep package and message names as they are, since stored `google.protobuf.Any` type URLs name them.

## Directed Acyclic Graph (dag.proto)

Computation graph represenetd by multiple nodes with input and outputs connected by arcs.

* Each `Node` transforms an input `ValueMap` (wire_types.proto) into an output `ValueMap`.
* A `ValueMap` is represented as multiple `Slots` each with an associated `DataType` (type_system.proto). Each Node can have input slots (that represent the input ValueMap) and output slots (that represent the output ValueMap).
* Each (required) input Slot of a Node must be connected via a directed `Arc` to the output Slot of another Node
* Node inputs and outputs are converted on the wire to a ValueMap (wire_types.proto)
* ValueMap is converted to expected input `DataTypes` at runtime via client libraries

### Node subtypes

* Functions: rpc synchronous or asynchronous
* Widgets: represent an interactive flow, always asynchronous
* Variables: simplify one-to-many wirings, one input/output slot of the same DataType
* Fixtures: only one output slot of the DataType of the stored Value
* Sockets: data streaming

### Node metadata

Part of the DAG nodes metadata is stored at edit-time, part is retrieved or updated at runtime (E.G. function-metadata)

### DAG calculation

At runtime the data DAG is updated using the following process:

1. compute relevant sub-DAG to be recalculated
2. skip nodes with write-time errors and their descendants (assign mq.wire_types.Error to these ndoes)
3. topologically sort the remaining nodes
4. calculate nodes in topological order
5. skip nodes with run-time errors and their descendants (assign mq.wire_types.Error to these nodes)

## Wire Types (wire_types.proto)

`ValueMap` is the main data type used on the wire in a computation DAG (dag.proto). DAG Nodes consume a ValueMap as input and return a ValueMap as output.

A `Value` in a ValueMap can represent one of the following:

* `Scalar`
* `Series`
* `MultiMap`
* `MixedList`
* `MixedMap`
* `MixedTable`
* `Error`

### Scalar Types

* double
* string
* int64
* bool
* Timestamp
* bytes
* Any

### Containers of consistent scalar types

* Series
* MultiMap

### Containers of mixed scalar types

* MixedList
* MixedMap
* MixedTable

### Singleton ValueMap

If a single Value is returned or consumed, "_" is used as the name by conventions.

## Type system (type_system.proto)

`DataTypes` can optionally be used to annotate expected Node inputs and outputs.

On the wire, ValueMap is used, a ValueMap can be cast in and out into the expected DataTypes. Casting is only possible between compatible pairs of ValueMap value types and DataTypes. Client libraries are used to perform DataType validation and cast ValueMap in/out.

## Dagboard (dagboard.proto)

The dagboard structure is the following:

* Input Panel
  * Input Widgets
* Tabs
  * Tab
    * Input Panel
      * Input Widgets
    * Pages
      * Page
        * Input Panel
          * Input Widgets
        * Visualization Widgets
          * Visualization Widget
            * Input Panel
              * Input Widgets
* Portal
  * Modal Visualization Widgets
    * Visualization Widget
      * Input Panel
        * Input Widgets
  * Modal Dagboards (embedded via a special Visualization Widgets whereby variables of the current dagboard are passed through to the modal dagboard)

NB:
* Uncollapsed page inputs can be merged into the tab input panel
* Current tab inputs can be merged into the dagboard input panel

### Layouts

Grid Layouts depend on breakpoints which depend on the viewport size. Besize typical layout modes (E.G. `SMALL`, `MEDIUM`, `LARGE`) which depend on the viewport size, a special `REPORT` layout mode is used for reports.

A Grid Layout defines the number of columns and the row height for a given layout mode. Visualization Widgets can be laid out within a page according to the layout for the relevant layout mode.

### Report Layout Mode

In Report Layout mode, only visualization widgets inside of pages are shown and Pages have spacific size and layouts matching physical paper dimensions. Typically a light theme is used.

### Dagboard Settings

Dagboard Settings define the grid layout (number of columns) and the appearance. Settings can be partially specified.

Dagboard grid layout and appearance can be overridden via runtime settings (E.G. a user can display a dagboard as 3 columns or as equally sized widgets). Layouts and styles defined via site/org/user level settings act as fallback and/or can override dagboard-level layouts and style except for REPORT layout. Settings are applied in the following order:

  0. Runtime override
  1. Global override
  2. Org override
  3. User override
  4. Dagboard
  5. User fallback
  6. Org fallback
  7. Global fallback
