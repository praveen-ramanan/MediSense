import { DemoBanner } from "@/components/DemoBanner";
import { LoginForm } from "@/components/demo/LoginForm";

export const metadata = { title: "Log in · MediSense" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="overflow-hidden rounded-2xl">
        <DemoBanner>Demo: any email and password opens the sample account.</DemoBanner>
      </div>
      <LoginForm />
    </div>
  );
}
