import { useMemo, useState } from 'react';

import { LOG_TYPES, type LogLevel, type LogType } from '../types/types.ts';

type LoggingConfig = {
  level: LogLevel;
  enabled_types: LogType[];
};

const DEFAULT_LOGGING_CONFIG: LoggingConfig = {
  level: 'INFO',
  enabled_types: [...LOG_TYPES],
};
const STORAGE_KEY = '__LOGGING_CONFIG__';

export function getLoggingConfig(): LoggingConfig {
  const loggingConfigString = localStorage.getItem(STORAGE_KEY);

  return loggingConfigString == null
    ? DEFAULT_LOGGING_CONFIG
    : JSON.parse(loggingConfigString);
}

export function useLoggingConfig() {
  // init
  const initLoggingConfig: LoggingConfig = useMemo(() => {
    return getLoggingConfig();
  }, []);

  // local state
  const [loggingConfig, setLoggingConfig] = useState(initLoggingConfig);

  return {
    config: loggingConfig,
    setLogLevel: (level: LogLevel) => {
      const newConfig: LoggingConfig = {
        ...loggingConfig,
        level,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfig));
      setLoggingConfig(newConfig);
    },
    toggleLogType: (type: LogType) => {
      let typeRemoved = false;
      const enabled_types = loggingConfig.enabled_types.filter((t) => {
        if (t === type) {
          typeRemoved = true;
          return false;
        }
        return true;
      });
      if (!typeRemoved) {
        enabled_types.push(type);
      }
      const newConfig: LoggingConfig = {
        ...loggingConfig,
        enabled_types,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(newConfig));
      setLoggingConfig(newConfig);
    },
    reset: () => {
      localStorage.removeItem(STORAGE_KEY);
      setLoggingConfig(DEFAULT_LOGGING_CONFIG);
    },
  };
}
