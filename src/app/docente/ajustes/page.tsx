import type { Metadata } from "next";
import { TeacherSettings } from "@/components/teacher/teacher-views";

export const metadata: Metadata = { title: "Configuración · Panel docente" };

export default function Page() {
  return <TeacherSettings />;
}
