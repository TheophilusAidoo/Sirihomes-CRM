import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { getSettings } from "@/lib/db";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  try {
    const c = (await getSettings()).company;
    const title = c.product || c.name || "SIRIHOMES CRM";
    return { title: { default: title, template: `%s · ${title}` }, description: `Real estate CRM & lead management for ${c.name || "SIRIHOMES"}` };
  } catch {
    return { title: { default: "SIRIHOMES CRM", template: "%s · SIRIHOMES CRM" }, description: "Real estate CRM & lead management for SIRIHOMES" };
  }
}
export const viewport: Viewport = { themeColor: "#0638C9", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body>
        {children}
        <Toaster position="top-right" richColors closeButton toastOptions={{ style: { borderRadius: 14 } }} />
      </body>
    </html>
  );
}
