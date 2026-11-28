import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { UserBar } from "@/components/brand/user-bar";
import { ShopView } from "@/components/shop/shop-view";
import { T } from "@/i18n/t";

export const metadata: Metadata = { title: "Tienda" };

export default function TiendaPage() {
  return (
    <>
      <header className="topbar">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
          <Logo href="/mapa" />
          <div className="flex items-center gap-4">
            <Link
              href="/mapa"
              className="hidden min-h-[44px] items-center px-2 text-sm font-semibold text-muted hover:text-fg sm:inline-flex"
            >
              <T k="nav.map" />
            </Link>
            <UserBar />
          </div>
        </div>
      </header>
      <main className="rise mx-auto max-w-6xl px-4 pb-16 pt-6">
        <ShopView />
      </main>
    </>
  );
}
