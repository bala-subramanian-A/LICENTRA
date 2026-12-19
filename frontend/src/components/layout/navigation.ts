import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  Building2,
  ClipboardCheck,
  FileBarChart2,
  FolderOpen,
  LayoutDashboard,
  MessageSquareText,
  Settings,
  UserCircle2,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  description?: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const WORKSPACE_NAV_GROUPS: NavGroup[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        href: "/dashboard",
        icon: LayoutDashboard,
        description: "Workspace overview and onboarding steps",
      },
    ],
  },
  {
    title: "Licensing & Entities",
    items: [
      {
        label: "My Businesses",
        href: "/businesses",
        icon: Building2,
        description: "Manage registered food business profiles",
      },
      {
        label: "New Assessment",
        href: "/assessments/new",
        icon: ClipboardCheck,
        description: "Start a guided FSSAI readiness assessment",
      },
    ],
  },
  {
    title: "Compliance",
    items: [
      {
        label: "Document Centre",
        href: "/documents",
        icon: FolderOpen,
        description: "Track required proofs and premises records",
      },
      {
        label: "Compliance Reports",
        href: "/reports",
        icon: FileBarChart2,
        description: "Review generated preparation summaries",
      },
      {
        label: "Regulatory Guidance",
        href: "/guidance",
        icon: BookOpen,
        description: "Reference FSSAI preparation standards",
      },
      {
        label: "LICENTRA Assistant",
        href: "/assistant",
        icon: MessageSquareText,
        description: "Ask questions about licensing preparation",
      },
    ],
  },
  {
    title: "Account",
    items: [
      {
        label: "Settings",
        href: "/settings",
        icon: Settings,
        description: "Workspace preferences and security",
      },
      {
        label: "Profile",
        href: "/profile",
        icon: UserCircle2,
        description: "Account identity and contact details",
      },
    ],
  },
];

export function resolvePageMeta(pathname: string): {
  title: string;
  subtitle: string;
} {
  for (const group of WORKSPACE_NAV_GROUPS) {
    for (const item of group.items) {
      if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
        return {
          title: item.label,
          subtitle: item.description ?? "LICENTRA Compliance Workspace",
        };
      }
    }
  }

  return {
    title: "Workspace",
    subtitle: "LICENTRA Regulatory Preparation Platform",
  };
}

