import { LiveAttendance } from "@/features/attendance/live-attendance";

export default function Page({ searchParams }: { searchParams: Promise<{ session?: string; student?: string | string[]; message?: string }> }) {
  return <LiveAttendance role="parent" searchParams={searchParams} />;
}
