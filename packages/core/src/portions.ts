/** USDA lists this first for coffee, tea and cola; it is a unit of measure, not an amount. */
const FLUID_OUNCE = '1 fl oz';

/** The portion to start from when the user has never logged the food. */
export function defaultPortion<P extends { label: string | null }>(portions: readonly P[]): P | undefined {
  return portions.find((portion) => portion.label !== FLUID_OUNCE) ?? portions[0];
}
