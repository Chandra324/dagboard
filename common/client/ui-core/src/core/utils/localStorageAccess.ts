type LocalStorageValue<T> = {
  value: T;
  timestamp: number;
};

export function localStorageGetItem<T>(
  key: string
): LocalStorageValue<T> | null {
  const item = localStorage.getItem(key);
  if (item === null) {
    return null;
  }
  const storageValue = JSON.parse(item) as LocalStorageValue<T>;
  // maybe use an expiration time
  // const now = new Date().getTime();
  // if (now - timestamp > 1000 * 60 * 60 * 24) {
  //   localStorage.removeItem(key);
  //   return null;
  // }
  return storageValue;
}

export function localStorageSetItem<T>(key: string, value: T) {
  const storageValue: LocalStorageValue<T> = {
    value,
    timestamp: new Date().getTime(),
  };
  localStorage.setItem(key, JSON.stringify(storageValue));
}
