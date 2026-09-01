import { Suspense } from "react";
import type { Metadata } from "next";
import { WorkbenchRoute } from "@/components/workbench/workbench-route";

const description =
  "Bring images in, edit them, decide how they come out — all in your browser.";

// Every tool is the same bench reached with a different ?intent=, so the bare
// path is the one URL worth indexing.
export const metadata: Metadata = {
  title: "Workbench",
  description,
  alternates: { canonical: "/workbench" },
  openGraph: { url: "/workbench", title: "Workbench — IMG.", description },
  twitter: { title: "Workbench — IMG.", description },
};

export default function WorkbenchPage() {
  return (
    <Suspense fallback={null}>
      <WorkbenchRoute />
    </Suspense>
  );
}
