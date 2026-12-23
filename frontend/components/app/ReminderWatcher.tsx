"use client";

import { useEffect, useRef } from "react";
import { useApp } from "@/lib/app/store";
import { doseEntries, dueReminders, takenSet } from "@/lib/app/selectors";
import { dayKey } from "@/lib/schedule";
import { useMinuteClock } from "@/lib/useLocalStorage";
import { useToast } from "@/components/Toaster";

/**
 * Reminds about due doses while MediSense is open in a tab. Reminders with the
 * browser closed would need a push service, which is not connected.
 */
export function ReminderWatcher() {
  const { state } = useApp();
  const toast = useToast();
  const clock = useMinuteClock();
  const shown = useRef(new Map<string, number>());

  useEffect(() => {
    if (!clock || !state.reminderSettings.browser) return;
    const now = new Date(clock);
    for (const profile of state.profiles.filter((p) => p.access.isOwner)) {
      const due = dueReminders(
        doseEntries(state, profile.id),
        now,
        takenSet(state, profile.id, dayKey(now)),
        shown.current,
        state.reminderSettings.snoozeMinutes
      );
      for (const slot of due) {
        const key = `${dayKey(now)}:${slot.key}`;
        shown.current.set(key, now.getTime());
        const title = `Time for ${slot.entry.name}`;
        const body = `${profile.name} · ${slot.time}${slot.entry.withFood ? " · with food" : ""}`;
        toast({ tone: "info", title, body });
        if ("Notification" in window && Notification.permission === "granted") {
          try {
            new Notification(title, { body, tag: key }); // the tag stops two tabs from showing it twice
          } catch {
            // Android Chrome only allows notifications from a service worker. The toast still shows.
          }
        }
      }
    }
  }, [clock, state, toast]);

  return null;
}
