import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Orbitron } from 'next/font/google';
// @ts-ignore CSS side-effect imports are handled by Next.js at build time.
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
});
const orbitron = Orbitron({
  subsets: ['latin'],
  weight: ['500', '700', '900'],
  variable: '--font-orbitron',
});

export const metadata: Metadata = {
  title: 'ULTRON // Personal Autonomous AI Interface',
  description:
    'Futuristic voice & autonomous personal AI assistant powered by Gemini, ElevenLabs, YouTube Data API, Google Calendar, and real-time telemetry.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrains.variable} ${orbitron.variable}`}
    >
      <body suppressHydrationWarning className="font-sans antialiased scanlines min-h-screen selection:bg-red-600/40 selection:text-white">
        {children}
      </body>
    </html>
  );
}
