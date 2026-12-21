"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Save } from "lucide-react";
import { VoiceBusinessAssistant } from "@/components/businesses/VoiceBusinessAssistant";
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
  VoiceExtractedBusinessFields,
} from "@/types";

interface FormErrors {
  name?: string;
  addressLine1?: string;
  city?: string;
  district?: string;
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
  initialVoiceOpen = false,
}: {
  mode: "create" | "edit";
  initialBusiness?: BusinessProfile;
  initialVoiceOpen?: boolean;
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
  const [district, setDistrict] = React.useState(initialBusiness?.district ?? "");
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
  const formRef = React.useRef<HTMLFormElement | null>(null);

  const hasRequiredFormFields = React.useMemo(
    () =>
      name.trim().length >= 2 &&
      addressLine1.trim().length >= 5 &&
      city.trim().length > 0 &&
      district.trim().length > 0 &&
      state.trim().length > 0 &&
      /^[1-9]\d{5}$/.test(pincode.trim()) &&
      (!contactEmail.trim() ||
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())),
    [name, addressLine1, city, district, state, pincode, contactEmail]
  );

  const currentDraft = React.useMemo<VoiceExtractedBusinessFields>(
    () => ({
      name: name.trim() || null,
      legalName: legalName.trim() || null,
      entityType,
      foodCategory,
      foodCategorySummary: foodCategorySummary.trim() || null,
      addressLine1: addressLine1.trim() || null,
      city: city.trim() || null,
      district: district.trim() || null,
      state: state.trim() || null,
      pincode: pincode.trim() || null,
      annualTurnoverBand: annualTurnoverBand || null,
      contactEmail: contactEmail.trim() || null,
      contactPhone: contactPhone.trim() || null,
    }),
    [
      name,
      legalName,
      entityType,
      foodCategory,
      foodCategorySummary,
      addressLine1,
      city,
      district,
      state,
      pincode,
      annualTurnoverBand,
      contactEmail,
      contactPhone,
    ]
  );

  const applyVoiceFields = React.useCallback(
    (fields: VoiceExtractedBusinessFields) => {
      if (fields.name) setName(fields.name);
      if (fields.legalName) setLegalName(fields.legalName);
      if (fields.entityType) setEntityType(fields.entityType);
      if (fields.foodCategory) setFoodCategory(fields.foodCategory);
      if (fields.foodCategorySummary) {
        setFoodCategorySummary(fields.foodCategorySummary);
      }
      if (fields.addressLine1) setAddressLine1(fields.addressLine1);
      if (fields.city) setCity(fields.city);
      if (fields.district) setDistrict(fields.district);
      if (fields.state) setState(fields.state);
      if (fields.pincode) setPincode(fields.pincode);
      if (fields.annualTurnoverBand) {
        setAnnualTurnoverBand(fields.annualTurnoverBand);
      }
      if (fields.contactEmail) setContactEmail(fields.contactEmail);
      if (fields.contactPhone) setContactPhone(fields.contactPhone);
      setErrors({});
    },
    []
  );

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
    if (!district.trim()) {
      next.district = "District is required.";
    }
    if (!state.trim()) {
      next.state = "Operating state is required.";
    }
    if (!/^[1-9]\d{5}$/.test(pincode.trim())) {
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

  async function submitBusinessForm() {
    if (!validate()) return;

    const basePayload = {
      name: name.trim(),
      legalName: legalName.trim() || name.trim(),
      entityType,
      foodCategory,
      foodCategorySummary:
        foodCategorySummary.trim() || FOOD_CATEGORY_LABELS[foodCategory],
      addressLine1: addressLine1.trim(),
      city: city.trim(),
      district: district.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      annualTurnoverBand,
    };

    setIsSaving(true);
    const result =
      mode === "create"
        ? await createBusiness({
            ...basePayload,
            contactEmail: contactEmail.trim() || undefined,
            contactPhone: contactPhone.trim() || undefined,
          } satisfies BusinessInput)
        : initialBusiness
          ? await updateBusiness(initialBusiness.id, {
              ...basePayload,
              contactEmail: contactEmail.trim() || null,
              contactPhone: contactPhone.trim() || null,
            })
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
      description: `${basePayload.name} saved successfully.`,
    });
    router.push("/businesses");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitBusinessForm();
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

      <VoiceBusinessAssistant
        mode={mode}
        initialOpen={initialVoiceOpen}
        isBackendConfigured={isBackendConfigured}
        currentDraft={currentDraft}
        hasRequiredFormFields={hasRequiredFormFields}
        isSubmitting={isSaving}
        onApplyExtractedFields={applyVoiceFields}
        onVerifyAndSubmit={submitBusinessForm}
        onFocusManualForm={() =>
          formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
        }
      />

      <form ref={formRef} onSubmit={handleSubmit} noValidate>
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

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="City"
                  placeholder="e.g. Bengaluru"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  error={errors.city}
                  required
                />
                <Input
                  label="District"
                  placeholder="e.g. Bengaluru Urban"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  error={errors.district}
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
