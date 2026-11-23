import { BarChart3, FolderGit2, LayoutDashboard, LayoutTemplate, Settings, Sparkles, type LucideIcon } from "lucide-react";

export const dashboardNav: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/projects", label: "My Projects", icon: FolderGit2 },
  { href: "/dashboard/analysis", label: "AI Analysis", icon: Sparkles },
  { href: "/dashboard/portfolio", label: "Portfolio Editor", icon: LayoutTemplate },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];
