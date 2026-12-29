import type { Order } from "./market";
import { env } from "cloudflare:workers";
const config = env as unknown as Record<string, string>;
export function isDemo() {
  return config.PAYMENTS !== "zoho";
}
let cached: { value: string; until: number } | undefined;
async function token() {
  if (cached && cached.until > Date.now()) return cached.value;
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: config.ZOHO_CLIENT_ID,
    client_secret: config.ZOHO_CLIENT_SECRET,
    refresh_token: config.ZOHO_REFRESH_TOKEN,
  });
  const res = await fetch("https://accounts.zoho.in/oauth/v2/token", {
    method: "POST",
    body,
  });
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw Error("Payment account unavailable");
  cached = { value: data.access_token, until: Date.now() + 3000000 };
  return cached.value;
}
type Link = {
  payment_link_id: string;
  url: string;
  amount_paid: string;
  currency: string;
  status: string;
  reference_id: string;
};
export async function payment(o: Order, origin: string, cancel = false) {
  const path = o.link ? "/" + o.link + (cancel ? "/cancel" : "") : "";
  const res = await fetch(
    "https://payments.zoho.in/api/v1/paymentlinks" +
      path +
      "?account_id=" +
      config.ZOHO_ACCOUNT_ID,
    {
      method: cancel ? "PUT" : o.link ? "GET" : "POST",
      headers: {
        Authorization: "Zoho-oauthtoken " + (await token()),
        "Content-Type": "application/json",
      },
      body: o.link
        ? undefined
        : JSON.stringify({
            amount: o.total,
            currency: "INR",
            description: "Pookal order " + o.id.slice(0, 8),
            reference_id: o.id.replaceAll("-", ""),
            return_url: origin + "/payment?id=" + o.id,
          }),
    },
  );
  const link = ((await res.json()) as { payment_links?: Link }).payment_links;
  if (
    !res.ok ||
    !link ||
    link.reference_id !== o.id.replaceAll("-", "") ||
    link.currency !== "INR" ||
    (o.link && link.payment_link_id !== o.link)
  )
    throw Error("Payment verification failed");
  return link;
}
