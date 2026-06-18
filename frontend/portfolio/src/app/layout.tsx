import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Soham Pingat | Software Test Engineer & QA Automation',
  description:
    'Detail-oriented Software Test Engineer with enterprise experience in API testing, backend validation, and test automation. Specializing in Java, Selenium, Rest Assured, and Cucumber.',
  keywords: [
    'Software Test Engineer',
    'QA Automation',
    'Test Automation',
    'API Testing',
    'Selenium',
    'Java',
    'Rest Assured',
    'Cucumber',
    'BDD',
    'Backend Validation',
    'Quality Assurance',
    'SDET',
    'CI/CD',
    'Jenkins',
    'Postman',
    'JUnit',
    'TestNG',
    'Agile Testing',
    'Soham Pingat',
  ],
  authors: [{ name: 'Soham Pingat' }],
  creator: 'Soham Pingat',
  openGraph: {
    title: 'Soham Pingat | Software Test Engineer & QA Automation',
    description:
      'Detail-oriented Software Test Engineer with enterprise experience in API testing, backend validation, and test automation. Specializing in Java, Selenium, Rest Assured, and Cucumber.',
    type: 'website',
    locale: 'en_US',
    siteName: 'Soham Pingat Portfolio',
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
    <html lang="en" className={`dark ${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
