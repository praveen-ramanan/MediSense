import { DemoBanner } from "@/components/DemoBanner";
import { RegisterFlow } from "@/components/demo/RegisterFlow";

export const metadata = { title: "Create account · MediSense" };

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="overflow-hidden rounded-2xl">
        <DemoBanner>Demo: no account is created and nothing is sent anywhere.</DemoBanner>
      </div>
      <RegisterFlow />
    </div>
  );
}
