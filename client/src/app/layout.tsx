import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "EduConnect — 1-on-1 Mentorship Platform",
  description:
    "Real-time 1-on-1 mentor-student mentorship with video, messaging, and collaborative code editing.",
};

interface RootLayoutProps {
  readonly children: React.ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en">
      <body className="font-sans antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
