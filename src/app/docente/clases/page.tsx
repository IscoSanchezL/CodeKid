import type { Metadata } from "next";
import { TeacherDashboard } from "@/components/teacher/dashboard";
import { T } from "@/i18n/t";

export const metadata: Metadata = { title: "Mis clases · Panel docente" };

export default function DocenteClases() {
  return (
    <>
      <h1 className="mb-6 text-3xl font-extrabold"><T k="title.teacher" /></h1>
      <TeacherDashboard />
    </>
  );
}
