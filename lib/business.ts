import { z } from "zod";

const phone = z
  .string()
  .trim()
  .transform((value) => value.replace(/\D/g, ""))
  .refine(
    (value) => /^\d{10}$/.test(value) || /^[1-9]\d{11,14}$/.test(value),
    "Enter a valid phone number with country code or a 10 digit Indian number",
  );

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM time");

export const businessInformationSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80).default("Pookal"),
    primaryPhone: phone.default("919712564759"),
    additionalPhones: z
      .array(phone)
      .max(5)
      .default(["919042885007", "918148330515", "919344896687"]),
    whatsappNumber: phone.default("919712564759"),
    address: z
      .string()
      .trim()
      .min(8)
      .max(300)
      .default("FB 117, First Floor,\nKamarajar Flower Market,\nKoyambedu, Chennai – 600107,\nTamil Nadu, India."),
    mapsUrl: z
      .string()
      .url()
      .refine((value) => {
        const parsed = new URL(value);
        return parsed.protocol === "https:" && (
          parsed.hostname === "maps.app.goo.gl" ||
          parsed.hostname === "maps.google.com" ||
          parsed.hostname === "www.google.com" && parsed.pathname.startsWith("/maps") ||
          parsed.hostname === "google.com" && parsed.pathname.startsWith("/maps")
        );
      }, "Use a secure Google Maps URL")
      .default("https://maps.app.goo.gl/5kGPu7Hay1L14JEP6"),
    email: z.union([z.literal(""), z.string().trim().email().max(254)]).default(""),
    openingTime: time.default("08:00"),
    closingTime: time.default("20:00"),
    workingDays: z
      .array(z.number().int().min(0).max(6))
      .max(7)
      .refine((days) => new Set(days).size === days.length, "Choose each working day once")
      .default([1, 2, 3, 4, 5, 6, 0]),
    whatsappVisible: z.boolean().default(true),
  })
  .refine((value) => value.openingTime !== value.closingTime, {
    path: ["closingTime"],
    message: "Opening and closing times must differ",
  });

export type BusinessInformation = z.infer<typeof businessInformationSchema>;

export const defaultBusinessInformation = businessInformationSchema.parse({});

export function telephoneHref(value: string) {
  const digits = value.replace(/\D/g, "");
  return `tel:+${digits.length === 10 ? `91${digits}` : digits}`;
}

export function whatsappHref(value: string) {
  const digits = value.replace(/\D/g, "");
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}`;
}

export function formatTelephone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.startsWith("91") && digits.length === 12)
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return `+${digits}`;
}

export function formatWorkingDays(days: number[]) {
  return days.length === 7 ? "Monday to Sunday" :
    days.map(day => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day]).join(", ");
}

export function formatBusinessTime(value: string) {
  const [hour, minute] = value.split(":").map(Number);
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelveHour = hour % 12 || 12;
  return `${twelveHour}:${String(minute).padStart(2, "0")} ${suffix}`;
}
