import handler from "vinext/server/fetch-handler";
import { activateDuePrices } from "../lib/scheduled-pricing";

const admin = "admin.pookalfresh.in";
const shop = "pookalfresh.in";

export default {
  fetch(
    request: Request,
    env: Cloudflare.Env,
    ctx: ExecutionContext
  ) {
    const url = new URL(request.url);
    const path = url.pathname;
    const isAdmin = url.hostname === admin;

    // Redirect www to the main website
    if (url.hostname === "www." + shop) {
      url.hostname = shop;
      return Response.redirect(url.href, 308);
    }

    // Open dashboard automatically on admin domain
    if (isAdmin && path === "/") {
      url.pathname = "/admin/dashboard";
      return Response.redirect(url.href, 302);
    }

    // Redirect admin pages to the protected domain
    if (
      url.hostname === shop &&
      /^\/admin(\/|$)/.test(path)
    ) {
      url.hostname = admin;
      return Response.redirect(url.href, 307);
    }

    // Prevent staff authentication through public domains
    if (
      !isAdmin &&
      request.headers.has("cf-access-jwt-assertion")
    ) {
      request = new Request(request);
      request.headers.delete("cf-access-jwt-assertion");
    }

    return handler.fetch(request, env, ctx);
  },
  // A cron trigger can be enabled only through a separately reviewed production change.
  scheduled(_controller: ScheduledController, env: Cloudflare.Env, ctx: ExecutionContext) {
    ctx.waitUntil(activateDuePrices(env.DB, Date.now()));
  },
};
