import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequest } from "../functions/sitemap.xml";

const env = { API_ORIGIN: "https://api.example.test", PROXY_SECRET: "test-secret" };
const request = (method = "GET") => new Request("https://vtechelevators.in/sitemap.xml", { method });

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("sitemap", () => {
	it("lists public pages and current product slugs, without private URLs", async () => {
		const fetch = vi.fn().mockResolvedValue(Response.json({
			products: [{ slug: "home-elevator" }, { slug: "capsule---panoramic-lift" }, { slug: "home-elevator" }],
		}));
		vi.stubGlobal("fetch", fetch);
		const response = await onRequest({ request: request(), env });
		const xml = await response.text();

		expect(response.status).toBe(200);
		expect(response.headers.get("content-type")).toContain("application/xml");
		expect(fetch.mock.calls[0][0]).toBe("https://api.example.test/api/public/content");
		const locations = Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g), (match) => match[1]);
		expect(locations).toEqual([
			"https://vtechelevators.in/", "https://vtechelevators.in/products",
			"https://vtechelevators.in/projects", "https://vtechelevators.in/services",
			"https://vtechelevators.in/brochures", "https://vtechelevators.in/about",
			"https://vtechelevators.in/faqs", "https://vtechelevators.in/contact",
			"https://vtechelevators.in/quote", "https://vtechelevators.in/service-request",
			"https://vtechelevators.in/products/home-elevator",
			"https://vtechelevators.in/products/capsule---panoramic-lift",
		]);
	});

	it("encodes product slugs and responds to HEAD without a body", async () => {
		vi.stubGlobal("fetch", vi.fn().mockImplementation(() => Promise.resolve(Response.json({ products: [{ slug: "lift & cabin" }] }))));
		const get = await onRequest({ request: request(), env });
		expect(await get.text()).toContain("/products/lift%20%26%20cabin");
		const head = await onRequest({ request: request("HEAD"), env });
		expect(head.status).toBe(200);
		expect(await head.text()).toBe("");
	});

	it("reports upstream and invalid catalogue errors rather than serving an incomplete sitemap", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const fetch = vi.fn()
			.mockResolvedValueOnce(new Response("unavailable", { status: 500 }))
			.mockResolvedValueOnce(Response.json({ products: [{ slug: "../bad" }] }))
			.mockResolvedValueOnce(new Response("not json"))
			.mockResolvedValueOnce(Response.json({}));
		vi.stubGlobal("fetch", fetch);
		expect((await onRequest({ request: request(), env })).status).toBe(503);
		expect((await onRequest({ request: request(), env })).status).toBe(502);
		expect((await onRequest({ request: request(), env })).status).toBe(502);
		expect((await onRequest({ request: request(), env })).status).toBe(502);
	});
});
