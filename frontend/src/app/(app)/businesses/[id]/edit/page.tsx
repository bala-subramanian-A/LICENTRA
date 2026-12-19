"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { BusinessForm } from "@/components/businesses/BusinessForm";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/StateViews";

export default function EditBusinessPage() {
  const params = useParams<{ id: string }>();
  const { workspace, isLoadingData } = useWorkspace();

  const business = workspace.businesses.find((b) => b.id === params.id);

  if (isLoadingData) {
    return <SkeletonCard />;
  }

  if (!business) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Business profile not found"
          description="This business record could not be loaded. Ensure the backend API is connected and the record exists."
        />
        <div className="flex justify-center">
          <Link
            href="/businesses"
            className={buttonStyles({ variant: "outline", size: "sm" })}
          >
            Back to My Businesses
          </Link>
        </div>
      </div>
    );
  }

  return <BusinessForm mode="edit" initialBusiness={business} />;
}
