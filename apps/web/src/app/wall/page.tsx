"use client";

import React from "react";
import { WallView } from "@/components/WallView";
import { HowItWorksBanner } from "@/components/HowItWorksBanner";
import { TopQuestionsCarousel } from "@/components/TopQuestionsCarousel";

export default function DedicatedWallPage() {
  return (
    <>
      <HowItWorksBanner />
      <TopQuestionsCarousel />
      <WallView />
    </>
  );
}
