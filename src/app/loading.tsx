import { BrandLoader } from "@/components/shared/BrandLoader";

export default function RootLoading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-white dark:bg-slate-950">
      <BrandLoader variant="admin" label="Loading FETA LMS..." />
    </div>
  );
}
