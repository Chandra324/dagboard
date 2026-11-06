import type { ScalarMapValueType } from '../../../dashboards/types/LatestWidgetConfig.ts';

export type ParsedScalarMapEntry = {
  key: string;
  value: ScalarMapValueType;
  keyError?: string;
  valueError?: string;
};
export type ParsedScalarMap = ParsedScalarMapEntry[];

export type EntryChangeProps = {
  entryIdx: number;
} & (
  | {
      keyOrValue: 'key';
      newData: string;
    }
  | {
      keyOrValue: 'value';
      newData: ScalarMapValueType;
    }
);
