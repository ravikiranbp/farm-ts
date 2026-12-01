import { onRequest as proxyRequest } from "./api/[[path]]";

const ORIGIN = "https://vtechelevators.in";
const PUBLIC_PATHS = [
	"/", "/products", "/projects", "/services", "/brochures", "/about",
	"/faqs", "/contact", "/quote", "/service-request",
];

export async function onRequest({ request, env }: {
	request: Request;
	env: { API_ORIGIN: string; PROXY_SECRET: string };
}): Promise<Response> {
	if (request.method !== "GET" && request.method !== "HEAD") {
		return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
	}

	const contentRequest = new Request(new URL("/api/public/content", request.url));
	const response = await proxyRequest({ request: contentRequest, env });
	if (!response.ok) {
		console.error("Sitemap: public content request failed", response.status);
		return new Response("Sitemap temporarily unavailable", { status: 503 });
	}

	let content: unknown;
	try {
		content = await response.json();
	} catch (error) {
		console.error("Sitemap: invalid public content response", error);
		return new Response("Sitemap temporarily unavailable", { status: 502 });
	}
	if (!content || typeof content !== "object" || !("products" in content) || !Array.isArray(content.products)) {
		console.error("Sitemap: public content has no product list");
		return new Response("Sitemap temporarily unavailable", { status: 502 });
	}

	const paths = new Set(PUBLIC_PATHS);
	const products: unknown[] = content.products;
	for (const product of products) {
		const slug = product && typeof product === "object" && "slug" in product ? product.slug : undefined;
		if (typeof slug !== "string" || !slug.trim() || slug === "." || slug === ".." || /[/?#]/.test(slug)) {
			console.error("Sitemap: product has an invalid slug");
			return new Response("Sitemap temporarily unavailable", { status: 502 });
		}
		try {
			paths.add(`/products/${encodeURIComponent(slug)}`);
		} catch (error) {
			console.error("Sitemap: product slug cannot be encoded", error);
			return new Response("Sitemap temporarily unavailable", { status: 502 });
		}
	}

	const urls = Array.from(paths, (path) => `  <url><loc>${ORIGIN}${path.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</loc></url>`).join("\n");
	const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
	return new Response(request.method === "HEAD" ? null : xml, {
		headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" },
	});
}
