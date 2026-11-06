import type { WidgetConfig } from '@microquant/model/dashboards/types/LatestWidgetConfig';

/**
 * This is a utility function that is not 'NEEDED' but is useful for creating a widget config object.
 *
 * The reason we have this is because iff you create a strongly-typed config by explicitely stating the type is "WidgetConfig", then
 * typescript will use "widened types" (this means if you have explicitely stated a type, typescript will disregard this directly and will allow for a more expansive list of valid types).
 * Hence, when using this, we cannot infer the type of explicit properties.
 *
 * Iff you don't explicitly state the type, typescript will infer the type and use the most specific type possible.
 * This is useful because then we can use complex types like "WidgetConfig" and still have certain other properties be inferred.
 * However, with this, you loose the strong type-saftey when defining the config in the first place.
 *
 * To get the best of both worlds, we can use this utility function to create a strongly-typed config object whose property types can be inferred.
 * -----------------------------------------------------------------------------------------------------------------------------------------------
 *
 * Example of the problem:
 * const config: WidgetConfig = {...,outputs:[{name: "output1", type:"string", container:"scalar"}] ,...} as const;
 * export type CustomProps = WidgetProps<typeof config>;
 *
 * function(props: CustomProps) {
 *     const output 1= props.outputs.output1; // output1 is of type string | number | boolean | string[] <<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<<
 * }
 *
 * Partial Fix: simply remove "WidgetConfig" (it will be inferred when calling WidgetProps<typeof config>)
 * ^^^^^^^^^^^^^^^^ the problem here is now config does not have auto-complete and type-checking when defining the config object.
 *
 * Full Fix: use this utility function to create a strongly-typed config object whose property types can be inferred.
 */
export function createWidgetConfig<T extends WidgetConfig>(config: T): T {
  return config;
}
