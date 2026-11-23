"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <div className="mx-auto grid size-12 place-items-center rounded-xl bg-danger-soft text-danger"><AlertTriangle className="size-5" /></div>
      <h1 className="mt-4 text-lg font-semibold">This page couldn&apos;t load</h1>
      <p className="mt-2 text-sm text-fg-muted">Something went wrong on our side or your connection dropped. Your data is safe.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
