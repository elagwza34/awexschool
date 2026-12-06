export type RangeKey = "7" | "30" | "90";

export type KpiIcon = "students" | "teachers" | "pending" | "payments";

export interface TrendPoint {
  label: string;
  value: number;
}

export interface KpiCard {
  id: string;
  title: string;
  value: string;
  icon: KpiIcon;
  href: string;
  note?: string;
  change?: number | null;
}

export interface PendingRequest {
  id: string;
  title: string;
  description: string;
  count: number | null;
  href: string;
  tone: "warning" | "info";
}

export type ManagementIcon =
  | "users"
  | "content"
  | "groups"
  | "remedial"
  | "finance"
  | "support";

export interface ManagementRow {
  label: string;
  value: string;
}

export interface ManagementCard {
  id: string;
  title: string;
  icon: ManagementIcon;
  rows: ManagementRow[];
  href: string;
  linkLabel: string;
  wide?: boolean;
  chart?: TrendPoint[];
  chartLabel?: string;
}

export interface ActivityItem {
  id: string;
  description: string;
  entity: string;
  at: string;
  href?: string;
}

export interface NotificationItem {
  id: string;
  text: string;
  unread: boolean;
  at: string;
  href?: string;
}

export interface ChartSeries {
  key: string;
  label: string;
  points: TrendPoint[];
  emptyMessage?: string;
}

export interface OverviewData {
  generatedAt: string;
  range: RangeKey;
  canManagePlatform: boolean;
  financeRestricted: boolean;
  kpis: KpiCard[];
  pending: PendingRequest[];
  chart: ChartSeries[];
  management: ManagementCard[];
  activity: ActivityItem[];
  notifications: NotificationItem[];
  notificationsError: boolean;
}