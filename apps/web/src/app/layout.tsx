import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Providers } from '@/components/providers';
import './globals.css';

// Inter: built for screens, clear at small sizes, with true tabular figures for times and money.
// The opsz axis gives headings a tighter display cut automatically.
const inter = Inter({ variable: '--font-inter', subsets: ['latin'], axes: ['opsz'], display: 'swap' });
const mono = JetBrains_Mono({ variable: '--font-mono-face', subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'PhysioCare', template: '%s · PhysioCare' },
  description: 'Physiotherapy practice management — patients, scheduling, clinical notes and billing.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f5fa' },
    { media: '(prefers-color-scheme: dark)', color: '#0e1322' },
  ],
};

/** Applies the saved theme (dark by default) before first paint to avoid a flash. */
const themeScript = `(function(){try{var t=localStorage.getItem('pc-theme');if(t!=='light'&&t!=='dark'){t='dark'}document.documentElement.dataset.theme=t}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full text-fg">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
