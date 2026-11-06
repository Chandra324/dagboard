import type {
  ContainerType,
  NamedVariable,
} from '../../../../dashboards/types/LatestWidgetConfig.ts';

/** A variable with its value set: the type of variable that `hasValue` lets through. */
type WithValue<V> = V extends { value?: infer T }
  ? V & { value: NonNullable<T> }
  : never;

/**
 * A variable of container `C` with its value set, as each container's encoder receives it: a
 * missing value is sent as none before the container is looked at.
 */
export type SetVariable<C extends ContainerType> = Extract<
  WithValue<NamedVariable>,
  { container: C }
>;

/** Whether a variable's value is set, neither null nor undefined. */
export function hasValue(
  variable: NamedVariable
): variable is WithValue<NamedVariable> {
  return variable.value !== null && variable.value !== undefined;
}

/** A variable read from the wire: its container, type and value, without a name. */
export type VariableValue = Omit<NamedVariable, 'name'>;
