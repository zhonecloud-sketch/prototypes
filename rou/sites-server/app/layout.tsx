import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Atelier Roulette API",
  description: "Account and multiplayer services for Atelier Roulette.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
