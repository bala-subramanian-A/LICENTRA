"use client";

import * as React from "react";
import { Save, ShieldCheck, UserCircle2 } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { useWorkspace } from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/StateViews";
import { formatDate } from "@/lib/utils";

export default function ProfilePage() {
  const { user } = useAuth();

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl">
        <EmptyState
          icon={<UserCircle2 className="h-5 w-5" />}
          title="No active user profile"
          description="Sign in via Supabase Authentication to view and manage your account profile."
        />
      </div>
    );
  }

  return (
    <ProfileEditor
      key={`${user.id}-${user.fullName}-${user.organizationName ?? ""}`}
      initialName={user.fullName}
      email={user.email}
      initialPhone={user.phone ?? ""}
      initialRole={user.organizationRole ?? ""}
      initialOrg={user.organizationName ?? ""}
      userId={user.id}
      createdAt={user.createdAt}
    />
  );
}

function ProfileEditor({
  initialName,
  email,
  initialPhone,
  initialRole,
  initialOrg,
  userId,
  createdAt,
}: {
  initialName: string;
  email: string;
  initialPhone: string;
  initialRole: string;
  initialOrg: string;
  userId: string;
  createdAt?: string;
}) {
  const { updateProfile } = useWorkspace();
  const { notify } = useToast();

  const [fullName, setFullName] = React.useState(initialName);
  const [phone, setPhone] = React.useState(initialPhone);
  const [organizationRole, setOrganizationRole] = React.useState(initialRole);
  const [organizationName, setOrganizationName] = React.useState(initialOrg);
  const [nameError, setNameError] = React.useState<string | undefined>();
  const [isSaving, setIsSaving] = React.useState(false);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fullName.trim() || fullName.trim().length < 2) {
      setNameError("Full name must be at least 2 characters.");
      return;
    }
    setNameError(undefined);

    setIsSaving(true);
    const res = await updateProfile({
      fullName: fullName.trim(),
      phone: phone.trim(),
      organizationRole: organizationRole.trim(),
      organizationName: organizationName.trim(),
    });
    setIsSaving(false);

    if (!res.ok) {
      notify({
        variant: "error",
        title: "Unable to save profile",
        description: res.error,
      });
      return;
    }

    notify({
      variant: "success",
      title: "Profile updated",
      description: "Your profile details were updated.",
    });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 animate-fade-up">
      <form onSubmit={handleSave} noValidate>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-muted text-foreground">
                <UserCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <CardTitle>Account Profile</CardTitle>
                <CardDescription>
                  Manage your account identity and organization contact details.
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full Name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                error={nameError}
                required
              />
              <Input
                label="Email Address"
                value={email}
                disabled
                hint="Managed via Supabase Authentication"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Organization Name"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
              />
              <Input
                label="Role / Title"
                value={organizationRole}
                onChange={(e) => setOrganizationRole(e.target.value)}
              />
            </div>

            <Input
              label="Contact Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />

            <div className="rounded-xl border border-border bg-slate-50/70 px-4 py-3 text-xs text-muted-foreground flex items-center justify-between">
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-accent" />
                <span>Account ID: {userId}</span>
              </span>
              <span className="font-mono">
                Created {formatDate(createdAt)}
              </span>
            </div>
          </CardContent>

          <CardFooter>
            <span className="text-xs text-muted">
              Account identity is secured by Supabase Auth.
            </span>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSaving}
              leftIcon={<Save className="h-4 w-4" />}
            >
              Save Profile
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
