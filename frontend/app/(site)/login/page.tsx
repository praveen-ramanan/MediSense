import { Suspense } from "react";
import { LoginForm } from "@/components/app/LoginForm";

export const metadata = { title: "Log in · MediSense" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
