import "./globals.css";

export const metadata = {
  title: "Brightbird Reading Coach",
  description: "A live read-aloud coach for early readers with caregiver-safe screening summaries.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
