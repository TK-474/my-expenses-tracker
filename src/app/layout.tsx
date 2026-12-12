import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/auth-context";
import { TransactionsProvider } from "@/context/transactions-context";
import { UpdateWatcher } from "@/components/update-watcher";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  axes: ["opsz"],
});

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument-sans",
});

export const metadata: Metadata = {
  title: {
    default: "Ledger — My Expenses Tracker",
    template: "%s — Ledger",
  },
  description:
    "A beautifully kept book of your spending. Track expenses, set budgets, and understand where your money goes.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f2f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0b18" },
  ],
  // Lets the layout reach under the notch; pages pad with safe-area insets
  viewportFit: "cover",
};

// Applies the saved theme before first paint to avoid a flash
const themeScript = `(function(){try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}})()`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body
        className={`${bricolage.variable} ${instrumentSans.variable}`}
      >
        <AuthProvider>
          <TransactionsProvider>{children}</TransactionsProvider>
          <UpdateWatcher />
        </AuthProvider>
      </body>
    </html>
  );
}
