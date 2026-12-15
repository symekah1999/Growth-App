import type { Metadata } from "next";
import "./globals.css";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";

export const metadata: Metadata = {
  applicationName: "Growth OS",
  title: "Growth OS",
  description: "A private, all-in-one system for tracking growth across every dimension of life.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Growth OS",
  },
};

export const viewport = {
  themeColor: "#0a0a0a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var d=localStorage.getItem("growth-os-density");if(d==="comfortable")document.documentElement.dataset.density=d;var m=localStorage.getItem("growth-os-motion");if(m==="calm"||m==="off")document.documentElement.dataset.motion=m;if(localStorage.getItem("growthos.lock")&&sessionStorage.getItem("growthos.unlocked")!=="1"&&!["/login","/auth","/privacy","/terms"].some(function(p){return location.pathname.indexOf(p)===0}))document.documentElement.dataset.locked="1"}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-neutral-950 text-neutral-100 font-sans">
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
