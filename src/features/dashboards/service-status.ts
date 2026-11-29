export const serviceStatuses = ["new", "in-progress", "resolved"] as const;
export type ServiceStatusFilter = (typeof serviceStatuses)[number] | "all";

export function requestedServiceStatus(value: unknown): ServiceStatusFilter {
  return serviceStatuses.find((status) => status === value) ?? "all";
}
