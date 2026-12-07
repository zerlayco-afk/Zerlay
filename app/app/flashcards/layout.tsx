import type { ReactNode } from "react";
import { StudyTabs } from "@/components/app/study/StudyTabs";

export default function FlashcardsLayout({ children }: { children: ReactNode }) {
  return <><StudyTabs />{children}</>;
}
