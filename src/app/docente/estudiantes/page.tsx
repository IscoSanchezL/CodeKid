import type { Metadata } from "next";
import { TeacherStudents } from "@/components/teacher/teacher-views";

export const metadata: Metadata = { title: "Estudiantes · Panel docente" };

export default function Page() {
  return <TeacherStudents />;
}
