import type { Metadata, Viewport } from "next";
import { MagneticButtons } from "@/components/chat/magnetic-buttons";
import "./globals.css";

export const metadata: Metadata = {
  title: "EKC AI Helpdesk | Eranad Knowledge City Technical Campus",
  description:
    "Ask questions about admissions, courses, KTU academics, campus facilities, and placements at Eranad Knowledge City Technical Campus, Manjeri.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem("color-scheme");
    var meta = document.querySelector('meta[name="color-scheme"]');
    var value = (stored === "light" || stored === "dark") ? stored : "light dark";
    if (meta) meta.setAttribute("content", value);
    var isDark = stored === "dark" || (!stored && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", isDark);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">
        <MagneticButtons />
        {children}
      </body>
    </html>
  );
}
