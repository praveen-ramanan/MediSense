import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ToastProvider } from "@/components/Toaster";
import { PrefsApplier } from "@/lib/prefs";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MediSense",
  description: "Know your medicines. Reduce your risks.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col text-slate-900">
        <div className="app-bg" aria-hidden>
          <div className="blob left-[-6rem] top-[-4rem] h-80 w-80 bg-indigo-300" />
          <div className="blob right-[-5rem] top-40 h-96 w-96 bg-pink-300" style={{ animationDelay: "-4s" }} />
          <div className="blob bottom-[-6rem] left-1/3 h-96 w-96 bg-teal-200" style={{ animationDelay: "-8s" }} />
        </div>
        <PrefsApplier />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
