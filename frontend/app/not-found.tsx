import Link from "next/link";
import { SearchX } from "lucide-react";
import { Card } from "@/components/ui/Card";

export default function NotFound() {
  return (
    <Card className="mx-auto max-w-lg p-8 text-center">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white">
        <SearchX className="h-7 w-7" />
      </span>
      <h2 className="text-xl font-bold">Not found</h2>
      <p className="mt-2 text-sm text-slate-600">That patient or report does not exist.</p>
      <Link
        href="/"
        className="mt-5 inline-flex rounded-xl bg-gradient-to-r from-teal-500 to-indigo-600 px-4 py-2 text-sm font-semibold text-white"
      >
        Back to patients
      </Link>
    </Card>
  );
}
