export const serviceStatuses = ["new", "in-progress", "resolved"] as const;
export type ServiceStatusFilter = (typeof serviceStatuses)[number] | "all";

export function requestedServiceStatus(value: unknown): ServiceStatusFilter {
  return serviceStatuses.find((status) => status === value) ?? "all";
}

export function serviceActivityCursor(value: unknown) {
  return typeof value === "string" && /^[1-9][0-9]{0,18}$/.test(value) &&
    BigInt(value) <= BigInt("9223372036854775807") ? value : null;
}
