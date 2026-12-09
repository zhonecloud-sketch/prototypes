import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

export default {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    // The route handler receives a reconstructed Request without Cloudflare metadata.
    const countryHeader = "x-atelier-edge-country";
    const analyticsRequest = request.method === "POST" &&
      ["/api/account/analytics-visit", "/api/account/admin-analytics"].includes(new URL(request.url).pathname);
    if (analyticsRequest || request.headers.has(countryHeader)) {
      const headers = new Headers(request.headers);
      headers.delete(countryHeader);
      const country = analyticsRequest && [request.headers.get("cf-ipcountry"), request.cf?.country]
        .find((value): value is string => typeof value === "string" && /^[A-Z]{2}$/.test(value) && value !== "XX" && value !== "ZZ");
      if (country) headers.set(countryHeader, country);
      request = new Request(request, { headers });
    }
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    return runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx));
  },
};
