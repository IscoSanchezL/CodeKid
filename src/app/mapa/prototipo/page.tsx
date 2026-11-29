import type { Metadata } from "next";
import { WorldLab } from "@/components/scene3d/world-lab";

export const metadata: Metadata = { title: "Mundo 1 (prototipo)", robots: { index: false } };

export default function PrototipoMundoPage() {
  return <WorldLab />;
}
