// The object store's messages in the gateway's JSON, field for field as sos writes them: every
// field set, and null for an unset message. @microquant/contracts/shared/object_store_subset has
// their generated JSON types, in which every field is optional and none is null, so the
// store keeps these, which say what it writes.

import type { JsonObject } from '@bufbuild/protobuf';

/** SearchMetadata (object_store.proto:101): what a listing shows of an object, such as its icon. */
export type SearchMetadataJson = {
  singleValue: Record<string, string>;
  /** mq.wire_types.StringArray values. */
  multiValue: Record<string, { items: string[] }>;
};

/** ObjectMetadata (object_store.proto:64). */
export type ObjectMetadataJson = {
  /** SHA-256 of the object's type URL and binary value, in base64. */
  hash: string;
  /** The binary value's length, an int64. */
  bytes: string;
  schemaVersion: string;
  author: string;
  /** When the object was saved, a Timestamp. */
  mtimeUtc: string | null;
  /** The hash the save named as the object's parent, in base64. */
  parentHash: string;
  searchMetadata: SearchMetadataJson | null;
};

/** NamedObjectMetadata (object_store.proto:78). */
export type NamedObjectMetadataJson = {
  name: string;
  value: ObjectMetadataJson | null;
  bucket: string;
  org: string;
};

/** ObjectsMetadata (object_store.proto:85), what ListObjects answers. */
export type ObjectsMetadataJson = {
  items: NamedObjectMetadataJson[];
};

/** ObjectResponse (object_store.proto:96), what GetObject answers. */
export type ObjectResponseJson = {
  bucket: string;
  metadata: ObjectMetadataJson | null;
  /** The object, a google.protobuf.Any with "@type". */
  object: JsonObject | null;
  tags: string[];
};
