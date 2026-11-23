import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const styles = {
  info: { icon: Info, cls: "border-info/30 bg-info-soft text-info" },
  success: { icon: CheckCircle2, cls: "border-success/30 bg-success-soft text-success" },
  warning: { icon: AlertTriangle, cls: "border-warning/30 bg-warning-soft text-warning" },
  danger: { icon: XCircle, cls: "border-danger/30 bg-danger-soft text-danger" },
};

export function Alert({ variant = "info", title, children, action, className }: { variant?: keyof typeof styles; title: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  const { icon: Icon, cls } = styles[variant];
  return (
    <div role={variant === "danger" ? "alert" : "status"} className={cn("flex gap-3 rounded-xl border px-4 py-3", cls, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{title}</p>
        {children && <div className="mt-0.5 text-sm text-fg-muted">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}
