import type { Metadata, Viewport } from "next";
import "@fontsource/fira-sans/400.css";
import "@fontsource/fira-sans/500.css";
import "@fontsource/fira-sans/600.css";
import "@fontsource/bitter/400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "BriefReady: see your guesses before you price them",
  description: "Paste a client’s request, say what you would assume, and see which parts the client really said.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
