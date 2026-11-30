import type { Metadata } from "next";
import { TeacherReports } from "@/components/teacher/teacher-views";

export const metadata: Metadata = { title: "Informes · Panel docente" };

export default function Page() {
  return <TeacherReports />;
}
