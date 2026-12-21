import { PharmacyFinder } from "@/components/PharmacyFinder";

export const metadata = { title: "Nearby pharmacies · MediSense" };

export default function PharmaciesPage() {
  return (
    <div className="space-y-4">
      <p className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900">
        Extra feature, not in the product spec. Your location is sent to OpenStreetMap only when you tap “Use my location”.
      </p>
      <PharmacyFinder />
    </div>
  );
}
