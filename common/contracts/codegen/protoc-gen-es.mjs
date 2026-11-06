#!/usr/bin/env node
// protoc-gen-es for generate.mjs, with 64-bit integers as strings. The UI reads int64
// values as strings, as protojson writes them, but protobuf-es makes them bigint unless a field
// has the option jstype = JS_STRING, and it has no plugin option that covers every field. So this
// sets jstype = JS_STRING on every 64-bit integer field of the files to generate, then runs
// protoc-gen-es on the request. The protos don't change: jstype changes the type in JavaScript
// only, not the wire or JSON encoding. Map keys are strings in JavaScript anyway, and protobuf-es
// ignores jstype on map values, so map entries are left as they are.
import { createRequire } from 'node:module';

// The same CommonJS modules that protoc-gen-es's own bin loads. The package exports nothing but
// its bin, which reads the request from stdin itself.
const require = createRequire(import.meta.url);
const { create } = require('@bufbuild/protobuf');
const wkt = require('@bufbuild/protobuf/wkt');
const { runNodeJs } = require('@bufbuild/protoplugin');
const { protocGenEs } = require('@bufbuild/protoc-gen-es/dist/cjs/src/protoc-gen-es-plugin.js');

const { FieldDescriptorProto_Type: Type, FieldOptions_JSType: JSType, FieldOptionsSchema } = wkt;
const longTypes = new Set([Type.INT64, Type.UINT64, Type.SINT64, Type.FIXED64, Type.SFIXED64]);

/** @param {import('@bufbuild/protobuf/wkt').DescriptorProto[]} messages */
function longsAsStrings(messages) {
  for (const message of messages) {
    if (message.options?.mapEntry) continue;
    for (const field of message.field) {
      if (!longTypes.has(field.type)) continue;
      field.options ??= create(FieldOptionsSchema);
      field.options.jstype = JSType.JS_STRING;
    }
    longsAsStrings(message.nestedType);
  }
}

runNodeJs({
  name: protocGenEs.name,
  version: protocGenEs.version,
  /** @param {import('@bufbuild/protobuf/wkt').CodeGeneratorRequest} request */
  run(request) {
    // protoc-gen-es reads the files to generate from sourceFileDescriptors when protoc sends them.
    for (const file of [...request.protoFile, ...request.sourceFileDescriptors]) {
      if (request.fileToGenerate.includes(file.name)) longsAsStrings(file.messageType);
    }
    return protocGenEs.run(request);
  },
});
