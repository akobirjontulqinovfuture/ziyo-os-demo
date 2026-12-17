import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DemoI18n } from "@/demo/providers";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin", "cyrillic"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://akobirjontulqinovfuture.github.io/ziyo-os-demo/"),
  title: { default: "ZIYO OS — O‘quv markazingiz. Hammasi nazoratda. (demo)", template: "%s · ZIYO OS" },
  description: "O‘quvchilar, to‘lovlar, darslar va jamoangiz yagona tizimda. Keraksiz murakkabliklarsiz.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F8FA" },
    { media: "(prefers-color-scheme: dark)", color: "#0D1014" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uz" className={manrope.variable + " h-full antialiased"} suppressHydrationWarning>
      <body className="min-h-full">
        <ThemeProvider>
          <DemoI18n>
            <TooltipProvider>{children}</TooltipProvider>
            <Toaster position="bottom-center" richColors={false} closeButton />
          </DemoI18n>
        </ThemeProvider>
      </body>
    </html>
  );
}
