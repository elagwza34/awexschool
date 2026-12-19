// The empty string omits a change. A nonempty field must contain two non-space endpoints.
export const educationalNamePattern = String.raw`\s*\S.*\S\s*`;
const nameExpression = new RegExp("^(?:" + educationalNamePattern + ")$", "u");

export function validEducationalName(value: unknown): value is string {
  return typeof value === "string" && value.length <= 100 && !/[\r\n]/.test(value) &&
    (value === "" || nameExpression.test(value));
}
