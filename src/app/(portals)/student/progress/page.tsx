import { LiveProgress } from "@/dashboards/shared/live-progress";

export const metadata = { title: "التقدّم والنشاط" };

export default function Page() {
  return <LiveProgress role="student" />;
}
