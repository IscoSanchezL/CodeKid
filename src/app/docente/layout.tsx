import { TeacherShell } from "@/components/teacher/teacher-shell";

export default function DocenteLayout({ children }: { children: React.ReactNode }) {
  return <TeacherShell>{children}</TeacherShell>;
}
