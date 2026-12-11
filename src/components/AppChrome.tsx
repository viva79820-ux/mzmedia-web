"use client";

import { usePathname } from "next/navigation";
import { CustomerFooter } from "@/components/customer/CustomerFooter";
import { CustomerHeader } from "@/components/customer/CustomerHeader";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";

function isPath(pathname: string, root: string) {
  return pathname === root || pathname.startsWith(`${root}/`);
}

export function AppChrome({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  if (isPath(pathname, "/os") || isPath(pathname, "/office")) {
    return <>{children}</>;
  }

  if (isPath(pathname, "/admin")) {
    return (
      <div className="flex min-h-full flex-col">
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
      </div>
    );
  }

  if (pathname === "/ask") {
    return (
      <div className="customer flex h-dvh flex-col overflow-hidden bg-white">
        <a className="skip-link" href="#main">
          본문으로 이동
        </a>
        <CustomerHeader key={pathname} />
        <main id="main" className="min-h-0 flex-1">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="customer flex min-h-full flex-col bg-white">
      <a className="skip-link" href="#main">
        본문으로 이동
      </a>
      <CustomerHeader key={pathname} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <CustomerFooter />
    </div>
  );
}
