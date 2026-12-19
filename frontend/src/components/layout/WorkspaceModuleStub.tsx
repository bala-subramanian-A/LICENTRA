import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { buttonStyles } from "@/components/ui/buttonStyles";
import { EmptyState } from "@/components/ui/StateViews";

export function WorkspaceModuleStub({
  phaseLabel,
  title,
  description,
  icon,
}: {
  phaseLabel: string;
  title: string;
  description: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Badge variant="info">{phaseLabel}</Badge>
        <Link
          href="/dashboard"
          className={buttonStyles({ variant: "ghost", size: "sm" })}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Dashboard</span>
        </Link>
      </div>

      <EmptyState
        icon={icon}
        title={title}
        description={description}
        action={
          <Link
            href="/dashboard"
            className={buttonStyles({ variant: "outline", size: "sm" })}
          >
            Return to Dashboard
          </Link>
        }
      />
    </div>
  );
}

