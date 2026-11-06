export function prettierBucket(bucket: string) {
  if (bucket === 'org') {
    return 'Public';
  } else if (bucket.startsWith('usr.')) {
    return 'Private';
  }
  return bucket;
}
