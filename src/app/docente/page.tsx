import type { Metadata } from "next";
import { TeacherHome } from "@/components/teacher/teacher-views";

export const metadata: Metadata = { title: "Inicio · Panel docente" };

export default function DocenteInicio() {
  return <TeacherHome />;
}
