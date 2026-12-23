import { RegisterFlow } from "@/components/app/RegisterFlow";

export const metadata = { title: "Create account · MediSense" };

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-xl">
      <RegisterFlow />
    </div>
  );
}
