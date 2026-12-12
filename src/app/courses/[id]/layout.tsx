import type { Metadata } from "next";
import { initialCourses } from "@/data";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const course = initialCourses.find((c) => c._id === id || c.slug === id);
  // Courses added in Course Studio exist only in the browser, so they get the generic title.
  return course
    ? { title: course.title, description: course.subtitle }
    : { title: "Program" };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
