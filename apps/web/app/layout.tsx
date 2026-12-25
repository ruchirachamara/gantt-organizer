import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { FlagsProvider } from "@/lib/flags/FlagsProvider";
import { ToastProvider } from "@/components/Toast";
import { ThemeProvider } from "@/components/Theme/ThemeProvider";
import { THEME_BOOTSTRAP_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Project Timeline",
  description: "Personal build schedule — a self-saving Gantt timeline.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en" data-theme="fern-kowhai" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
      </head>
      <body>
        <ToastProvider>
          <AuthProvider>
            <FlagsProvider>
              <ThemeProvider>{children}</ThemeProvider>
            </FlagsProvider>
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
