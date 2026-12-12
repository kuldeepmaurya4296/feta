import { Suspense } from "react";
import { connection } from "next/server";
import { CourseDetail } from "./CourseDetail";

/**
 * The layout's generateMetadata reads the course id from the URL. This empty marker tells
 * Next.js that per-request metadata is intended
 * (node_modules/next/dist/docs/messages/blocking-prerender-metadata-runtime.md).
 */
async function DynamicMarker() {
  await connection();
  return null;
}

export default function CourseDetailPage() {
  return (
    <>
      <CourseDetail />
      <Suspense fallback={null}>
        <DynamicMarker />
      </Suspense>
    </>
  );
}
