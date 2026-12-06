"use client";

import React from "react";
import { WallView } from "@/components/WallView";
import { HowItWorksBanner } from "@/components/HowItWorksBanner";

export default function DedicatedWallPage() {
  return (
    <>
      <HowItWorksBanner />
      <WallView />
    </>
  );
}
