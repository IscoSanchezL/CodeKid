import type { Metadata } from "next";
import { AvatarPrototype } from "@/components/avatar3d/prototype";

export const metadata: Metadata = { title: "Avatar Lab (prototipo)", robots: { index: false } };

export default function PrototipoPage() {
  return <AvatarPrototype />;
}
