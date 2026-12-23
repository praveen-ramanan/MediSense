"use client";

import { useState } from "react";
import { LifeBuoy, MessageSquare } from "lucide-react";
import { api } from "@/lib/api";
import { errorText, useApp } from "@/lib/app/store";
import { KNOWN_LIMITS } from "@/lib/safety";
import { SafetyStatement } from "@/components/SafetyStatement";
import { Card, SectionTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ErrorText, Label, inputClass } from "@/components/ui/Field";
import { PageHeader } from "@/components/app/PageHeader";
import { useToast } from "@/components/Toaster";
import { cn } from "@/lib/utils";

export function HelpPage() {
  const toast = useToast();
  const { state, mutate } = useApp();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await mutate(() => api.createTicket(subject, message));
      toast({ tone: "success", title: "Sent to support" });
      setSubject(""); setMessage(""); setError(null);
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader kicker="Support" title="Help">Questions about using MediSense. For questions about your medicines, talk to your doctor or pharmacist.</PageHeader>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle icon={<LifeBuoy className="h-5 w-5 text-indigo-500" />}>Ask support</SectionTitle>
          <form onSubmit={submit} className="space-y-3">
            <div><Label htmlFor="t-subject">Subject</Label><input id="t-subject" maxLength={150} className={cn(inputClass, "min-h-11")} value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
            <div><Label htmlFor="t-message">Message</Label><textarea id="t-message" rows={5} maxLength={2000} className={inputClass} value={message} onChange={(e) => setMessage(e.target.value)} /></div>
            <p className="text-xs text-slate-500">Support staff can read this. Leave out health details they don’t need.</p>
            {error && <ErrorText>{error}</ErrorText>}
            <Button type="submit" className="min-h-11 w-full">Send</Button>
          </form>
        </Card>
        <Card className="p-5">
          <SectionTitle icon={<MessageSquare className="h-5 w-5 text-pink-500" />}>Your questions</SectionTitle>
          {state.tickets.length === 0 ? <p className="text-sm text-slate-500">You have not asked anything yet.</p> : (
            <ul className="space-y-2 text-sm">
              {state.tickets.map((t) => (
                <li key={t.id} className="rounded-2xl bg-white/70 p-3 ring-1 ring-white">
                  <p className="flex justify-between gap-2 font-bold">{t.subject}<span className={cn("h-fit rounded-full px-2 py-0.5 text-xs", t.status === "open" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800")}>{t.status}</span></p>
                  <p className="whitespace-pre-wrap text-slate-600">{t.message}</p>
                  {t.reply && <p className="mt-2 whitespace-pre-wrap rounded-xl bg-indigo-50 p-2.5 text-indigo-950"><strong>Support:</strong> {t.reply}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Card className="p-5 text-sm text-slate-700"><strong>What the check does not cover yet:</strong> {KNOWN_LIMITS}</Card>
      <SafetyStatement />
    </div>
  );
}
