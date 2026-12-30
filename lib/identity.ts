/// <reference types="vite/client" />

import { env } from "cloudflare:workers";
import { headers } from "next/headers";
import { localStaffIdentity } from "@/lib/local-auth";

import {
  createRemoteJWKSet,
  jwtVerify,
} from "jose";

let keys:
  | ReturnType<typeof createRemoteJWKSet>
  | undefined;

export async function getStaffIdentity() {
  const localIdentity = localStaffIdentity(
    {
      enabled: env.LOCAL_DEV_AUTH,
      email: env.LOCAL_DEV_AUTH_EMAIL,
      role: env.LOCAL_DEV_AUTH_ROLE,
    },
    import.meta.env.DEV,
  );
  if (localIdentity) return localIdentity;

  const issuer = env.ACCESS_ISSUER;
  const audience = env.ACCESS_AUD;

  if (!issuer || !audience) {
    return null;
  }

  const validIssuer =
    /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/;

  if (!validIssuer.test(issuer)) {
    return null;
  }

  const requestHeaders = await headers();

  const token = requestHeaders.get(
    "cf-access-jwt-assertion"
  );

  if (!token) {
    return null;
  }

  try {
    keys ??= createRemoteJWKSet(
      new URL("/cdn-cgi/access/certs", issuer)
    );

    const { payload } = await jwtVerify(
      token,
      keys,
      {
        issuer,
        audience,
        algorithms: ["RS256"],
        requiredClaims: ["exp", "email", "sub"],
      }
    );

    if (typeof payload.email !== "string") {
      return null;
    }

    return {
      email: payload.email.toLowerCase(),
    };
  } catch {
    return null;
  }
}
