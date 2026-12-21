"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { BusinessForm } from "@/components/businesses/BusinessForm";

function NewBusinessContent() {
  const searchParams = useSearchParams();
  const initialVoiceOpen = searchParams.get("mode") === "voice";
  return <BusinessForm mode="create" initialVoiceOpen={initialVoiceOpen} />;
}

export default function NewBusinessPage() {
  return (
    <React.Suspense fallback={<BusinessForm mode="create" />}>
      <NewBusinessContent />
    </React.Suspense>
  );
}
