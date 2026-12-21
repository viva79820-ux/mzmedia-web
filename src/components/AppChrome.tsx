"use client";

import { usePathname } from "next/navigation";
import { CustomerFooter } from "@/components/customer/CustomerFooter";
import { CustomerHeader } from "@/components/customer/CustomerHeader";
import { PhoneConsultModal } from "@/components/customer/PhoneConsultModal";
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

  if (isPath(pathname, "/os") || isPath(pathname, "/office") || isPath(pathname, "/erp")) {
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
      <PhoneConsultModal />
    </div>
  );
}
