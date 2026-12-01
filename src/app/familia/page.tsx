import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { FamilyPanel } from "@/components/family/family-panel";

export const metadata: Metadata = { title: "Panel familiar" };

export default function FamiliaPage() {
  return (
    <>
      <header className="topbar">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <Logo href="/familia" />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-20">
        <FamilyPanel />
      </main>
    </>
  );
}
