"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Save } from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import {
  type BusinessInput,
  useWorkspace,
} from "@/components/providers/WorkspaceProvider";
import { Button } from "@/components/ui/Button";
import { buttonStyles } from "@/components/ui/buttonStyles";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { InfoBanner } from "@/components/ui/StateViews";
import { Textarea } from "@/components/ui/Textarea";
import {
  ENTITY_TYPE_LABELS,
  FOOD_CATEGORY_LABELS,
  INDIAN_STATES,
  TURNOVER_BANDS,
} from "@/lib/constants/business";
import type {
  BusinessEntityType,
  BusinessProfile,
  FoodBusinessCategory,
} from "@/types";

interface FormErrors {
  name?: string;
  addressLine1?: string;
  city?: string;
  state?: string;
  pincode?: string;
  contactEmail?: string;
}

const entityOptions = Object.entries(ENTITY_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const foodCategoryOptions = Object.entries(FOOD_CATEGORY_LABELS).map(
  ([value, label]) => ({
    value,
    label,
  })
);

const stateOptions = INDIAN_STATES.map((state) => ({
  value: state,
  label: state,
}));

const turnoverOptions = TURNOVER_BANDS.map((band) => ({
  value: band,
  label: band,
}));

export function BusinessForm({
  mode,
  initialBusiness,
}: {
  mode: "create" | "edit";
  initialBusiness?: BusinessProfile;
}) {
  const router = useRouter();
  const { isBackendConfigured, createBusiness, updateBusiness } = useWorkspace();
  const { notify } = useToast();

  const [name, setName] = React.useState(initialBusiness?.name ?? "");
  const [legalName, setLegalName] = React.useState(
    initialBusiness?.legalName ?? ""
  );
  const [entityType, setEntityType] = React.useState<BusinessEntityType>(
    initialBusiness?.entityType ?? "private_limited"
  );
  const [foodCategory, setFoodCategory] = React.useState<FoodBusinessCategory>(
    initialBusiness?.foodCategory ?? "cloud_kitchen"
  );
  const [foodCategorySummary, setFoodCategorySummary] = React.useState(
    initialBusiness?.foodCategorySummary ?? ""
  );
  const [addressLine1, setAddressLine1] = React.useState(
    initialBusiness?.addressLine1 ?? ""
  );
  const [city, setCity] = React.useState(initialBusiness?.city ?? "");
  const [state, setState] = React.useState(initialBusiness?.state ?? "Karnataka");
  const [pincode, setPincode] = React.useState(initialBusiness?.pincode ?? "");
  const [annualTurnoverBand, setAnnualTurnoverBand] = React.useState(
    initialBusiness?.annualTurnoverBand ?? TURNOVER_BANDS[1]
  );
  const [contactEmail, setContactEmail] = React.useState(
    initialBusiness?.contactEmail ?? ""
  );
  const [contactPhone, setContactPhone] = React.useState(
    initialBusiness?.contactPhone ?? ""
  );
  const [errors, setErrors] = React.useState<FormErrors>({});
  const [isSaving, setIsSaving] = React.useState(false);

  function validate(): boolean {
    const next: FormErrors = {};

    if (!name.trim() || name.trim().length < 2) {
      next.name = "Business name must be at least 2 characters.";
    }
    if (!addressLine1.trim() || addressLine1.trim().length < 5) {
      next.addressLine1 = "Premises street address is required.";
    }
    if (!city.trim()) {
      next.city = "City is required.";
    }
    if (!state.trim()) {
      next.state = "Operating state is required.";
    }
    if (!/^\d{6}$/.test(pincode.trim())) {
      next.pincode = "Enter a valid 6-digit Indian PIN code.";
    }
    if (
      contactEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())
    ) {
      next.contactEmail = "Enter a valid contact email address.";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validate()) return;

    const payload: BusinessInput = {
      name: name.trim(),
      legalName: legalName.trim() || name.trim(),
      entityType,
      foodCategory,
      foodCategorySummary:
        foodCategorySummary.trim() || FOOD_CATEGORY_LABELS[foodCategory],
      addressLine1: addressLine1.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      annualTurnoverBand,
      contactEmail: contactEmail.trim() || undefined,
      contactPhone: contactPhone.trim() || undefined,
    };

    setIsSaving(true);
    const result =
      mode === "create"
        ? await createBusiness(payload)
        : initialBusiness
          ? await updateBusiness(initialBusiness.id, payload)
          : { ok: false, error: "Business record not found." };
    setIsSaving(false);

    if (!result.ok) {
      notify({
        variant: "error",
        title: "Unable to save business",
        description: result.error,
      });
      return;
    }

    notify({
      variant: "success",
      title: mode === "create" ? "Business added" : "Business updated",
      description: `${payload.name} saved successfully.`,
    });
    router.push("/businesses");
  }

  return (
    <div className="space-y-5 animate-fade-up">
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/businesses"
          className={buttonStyles({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to My Businesses</span>
        </Link>
      </div>

      {!isBackendConfigured && (
        <InfoBanner
          variant="info"
          title="Backend API not connected"
          description="You can preview and validate the business profile form, while saving requires the backend API (NEXT_PUBLIC_API_BASE_URL)."
        />
      )}

      <form onSubmit={handleSubmit} noValidate>
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-muted text-foreground">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <CardTitle>
                  {mode === "create"
                    ? "Add New Food Business Profile"
                    : `Edit ${initialBusiness?.name ?? "Business Profile"}`}
                </CardTitle>
                <CardDescription>
                  Enter entity structure, operating location, and food category
                  details.
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Business / Brand Name"
                placeholder="e.g. Coastal Spice Cloud Kitchen"
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={errors.name}
                required
              />
              <Input
                label="Registered Legal Name"
                placeholder="e.g. Coastal Spice Foods Pvt. Ltd."
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                hint="Defaults to brand name if left blank."
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <Select
                label="Legal Entity Type"
                value={entityType}
                onChange={(e) =>
                  setEntityType(e.target.value as BusinessEntityType)
                }
                options={entityOptions}
                required
              />
              <Select
                label="Primary Food Category"
                value={foodCategory}
                onChange={(e) =>
                  setFoodCategory(e.target.value as FoodBusinessCategory)
                }
                options={foodCategoryOptions}
                required
              />
              <Select
                label="Annual Turnover Band"
                value={annualTurnoverBand}
                onChange={(e) => setAnnualTurnoverBand(e.target.value)}
                options={turnoverOptions}
              />
            </div>

            <Textarea
              label="Operational Activity Summary"
              placeholder="Describe food preparation, storage, packaging, or distribution activities at this premise..."
              value={foodCategorySummary}
              onChange={(e) => setFoodCategorySummary(e.target.value)}
            />

            <div className="border-t border-border pt-5 space-y-4">
              <p className="text-sm font-semibold text-foreground">
                Premises &amp; Contact Information
              </p>

              <Input
                label="Premises Address Line"
                placeholder="Plot / Door No., Street, Industrial Estate / Locality"
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                error={errors.addressLine1}
                required
              />

              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="City"
                  placeholder="e.g. Bengaluru"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  error={errors.city}
                  required
                />
                <Select
                  label="State / UT"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  options={stateOptions}
                  error={errors.state}
                  required
                />
                <Input
                  label="PIN Code"
                  placeholder="6-digit PIN"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  error={errors.pincode}
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Compliance Contact Email"
                  type="email"
                  placeholder="compliance@business.in"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  error={errors.contactEmail}
                />
                <Input
                  label="Contact Phone"
                  type="tel"
                  placeholder="+91 98XXX XXXXX"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                />
              </div>
            </div>
          </CardContent>

          <CardFooter>
            <Link
              href="/businesses"
              className={buttonStyles({ variant: "outline", size: "md" })}
            >
              Cancel
            </Link>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isSaving}
              leftIcon={<Save className="h-4 w-4" />}
            >
              {mode === "create" ? "Save Business Profile" : "Save Changes"}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
