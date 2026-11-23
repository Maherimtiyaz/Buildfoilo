import type { Metadata } from "next";
import { PageHeader } from "@/components/dashboard/page-header";
import { AnalyticsDashboard } from "@/components/dashboard/analytics-dashboard";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return (
    <>
      <PageHeader title="Analytics" description="Privacy-friendly view counts for your public portfolio. No cookies, IP addresses or user agents are stored." />
      <AnalyticsDashboard />
    </>
  );
}
