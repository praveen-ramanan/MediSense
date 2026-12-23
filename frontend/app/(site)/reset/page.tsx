import { Suspense } from "react";
import { ResetForm } from "@/components/app/ResetForm";

export const metadata = { title: "Choose a new password · MediSense" };

export default function ResetPage() {
  return (
    <div className="mx-auto max-w-md">
      <Suspense>
        <ResetForm />
      </Suspense>
    </div>
  );
}
