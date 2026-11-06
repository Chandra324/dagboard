type SettingType =
  | 'text'
  | 'multiselect'
  | 'select'
  | 'bool'
  | 'int'
  | 'float'
  | 'json'
  | 'css';
type SettingValueType = string | number | boolean | string[];

type SettingBase<T extends SettingType> = {
  type: T;
  isValid?: (value: SettingValueType) => string | undefined;
  info?: SettingInfo;
  section?: string;
};
type TextSetting = SettingBase<'text'>;
type BooleanSetting = SettingBase<'bool'>;
type IntegerSetting = SettingBase<'int'>;
type FloatSetting = SettingBase<'float'>;
type MultiSelectSetting = SettingBase<'multiselect'> & {
  options: string[];
};
type JSONSetting = SettingBase<'json'>;

type SelectSetting = SettingBase<'select'> & {
  options: { value: string; label: string }[];
  creatable?: boolean;
};

type CSSSetting = SettingBase<'css'>;

export type SettingCitation = {
  sourceName: string;
  sourceUrl: string;
  sourceIcon?: string;
};

export type SettingInfo = {
  title?: string;
  subtitle?: string;
  icon?: string;
  description?: string;
  codeExample?: string;
  citations?: readonly SettingCitation[];
};

export type Setting =
  | TextSetting
  | MultiSelectSetting
  | SelectSetting
  | BooleanSetting
  | IntegerSetting
  | FloatSetting
  | JSONSetting
  | CSSSetting;
