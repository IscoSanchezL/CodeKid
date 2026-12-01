import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { WorldMap } from "@/components/map/world-map";
import { T } from "@/i18n/t";

export const metadata: Metadata = { title: "Mapa de aventura" };

export default function MapaPage() {
  return (
    <div data-theme="dark" className="ar-page min-h-dvh text-fg">
      <header className="topbar">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Logo />
          <p className="hidden rounded-full bg-[#0b1440]/55 px-4 py-1 font-mono text-xs uppercase tracking-[0.25em] text-amber-100 backdrop-blur sm:block">
            <T k="map.touch" />
          </p>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 pb-12">
        <h1 className="sr-only"><T k="map.h1" /></h1>
        <WorldMap />
      </main>
    </div>
  );
}
