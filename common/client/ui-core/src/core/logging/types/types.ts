export const LOG_LEVELS = ['INFO', 'WARN', 'ERROR'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];
export const LOG_TYPES = ['RENDER', 'API', 'GENERAL'] as const;
export type LogType = (typeof LOG_TYPES)[number];
