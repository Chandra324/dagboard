import type { AppearanceSection } from '../Appearance.types.ts';
import {
  useAppearanceStore,
  useDefaultAppearance,
} from '../AppearanceProvider.tsx';
import { appearanceToParsedSection } from './converter/appearanceToParsedSection.ts';

/**
 * Parses the appearance to generate a configuration object. Use this hook to access the appearance throughout the app
 *
 * @param section - The section of the appearance to assemble.
 * @param conditionalMap - An object that maps template keys to boolean values. If a template key is present in this object and its value is false, the corresponding setting will be excluded from the parsed configuration object.
 * @returns A configuration object derived from the appearance store.
 */
export function useAppearance(
  section: AppearanceSection,
  conditionalMap?: Record<string, boolean>
) {
  const values = useAppearanceStore((s) => s.state);
  const { fields } = useDefaultAppearance();

  return appearanceToParsedSection(fields, values, section, conditionalMap);
}
