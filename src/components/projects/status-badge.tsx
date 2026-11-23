import { CheckCircle2, CircleDashed, Loader2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function AnalysisBadge({ status }: { status: "pending" | "processing" | "completed" | "failed" | null }) {
  switch (status) {
    case "completed":
      return <Badge variant="success"><CheckCircle2 /> Analyzed</Badge>;
    case "processing":
      return <Badge variant="accent"><Loader2 className="animate-spin" /> Analyzing</Badge>;
    case "pending":
      return <Badge variant="accent"><Loader2 className="animate-spin" /> Queued</Badge>;
    case "failed":
      return <Badge variant="danger"><XCircle /> Analysis failed</Badge>;
    default:
      return <Badge variant="neutral"><CircleDashed /> Not analyzed</Badge>;
  }
}
