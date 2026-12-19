import type { BusinessEntityType, FoodBusinessCategory } from "@/types";

export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Assam",
  "Bihar",
  "Chandigarh",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu and Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Tamil Nadu",
  "Telangana",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
] as const;

export const ENTITY_TYPE_LABELS: Record<BusinessEntityType, string> = {
  proprietorship: "Sole Proprietorship",
  partnership: "Partnership Firm",
  llp: "Limited Liability Partnership (LLP)",
  private_limited: "Private Limited Company",
  public_limited: "Public Limited Company",
  trust_or_society: "Trust / Cooperative Society",
  other: "Other Entity",
};

export const FOOD_CATEGORY_LABELS: Record<FoodBusinessCategory, string> = {
  cloud_kitchen: "Cloud Kitchen / Food Delivery",
  restaurant_cafe: "Restaurant / Cafe / QSR",
  bakery_confectionery: "Bakery & Confectionery",
  dairy_processing: "Dairy Processing & Cold Chain",
  packaged_foods_manufacturing: "Packaged Foods Manufacturing",
  wholesale_distribution: "Wholesale & Cold Storage",
  retail_grocery: "Retail Food & Grocery",
  catering_events: "Catering & Institutional Food",
};

export const TURNOVER_BANDS = [
  "Up to ₹12 Lakhs",
  "₹12 Lakhs – ₹20 Crores",
  "Above ₹20 Crores",
] as const;

