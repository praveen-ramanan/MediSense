"use client";

import { useEffect } from "react";
import { RefreshCw, ServerCrash } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Card className="mx-auto max-w-lg p-8 text-center">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-400 to-pink-500 text-white">
        <ServerCrash className="h-7 w-7" />
      </span>
      <h2 className="text-xl font-bold">Something went wrong</h2>
      <p className="mt-2 text-sm text-slate-600">
        MediSense could not load this page. The backend may be offline or returned an unexpected error.
      </p>
      <Button onClick={() => retry()} className="mt-5">
        <RefreshCw className="h-4 w-4" /> Try again
      </Button>
    </Card>
  );
}
