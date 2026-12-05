import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://raynabdar.me"),
  title: "Rayn Abdar",
  description: "Building, exploring, and understanding the systems that shape tomorrow.",
  authors: [{ name: "Rayn Abdar", url: "https://raynabdar.me" }],
  openGraph: {
    type: "website",
    url: "https://raynabdar.me",
    siteName: "Rayn Abdar",
    title: "Rayn Abdar",
    description: "Building, exploring, and understanding the systems that shape tomorrow.",
  },
  twitter: {
    card: "summary_large_image",
    creator: "@raynabdar",
    title: "Rayn Abdar",
    description: "Building, exploring, and understanding the systems that shape tomorrow.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;900&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
