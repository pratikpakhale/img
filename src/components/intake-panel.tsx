"use client";

import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/dropzone";
import { handOff } from "@/lib/intake";

export function IntakePanel() {
  const router = useRouter();

  // Unusable files travel too, so the workbench can say why they were dropped
  // rather than leaving a click that did nothing.
  const start = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    handOff(files);
    router.push("/workbench");
  };

  return <Dropzone onFiles={start} />;
}
