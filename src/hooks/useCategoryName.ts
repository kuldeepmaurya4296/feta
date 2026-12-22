"use client";

import { useLMS } from "@/context/LMSContext";
import { categoryName } from "@/lib/courseFilters";
import type { Course } from "@/data";

/** Returns a function giving a course's category name (admin-managed categories). */
export function useCategoryName() {
  const { categories } = useLMS();
  return (course: Pick<Course, "categoryId">) => categoryName(course, categories);
}
