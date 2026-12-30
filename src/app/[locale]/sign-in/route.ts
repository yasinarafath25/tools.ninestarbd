import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
/** There are no accounts any more. Old links and bookmarks lead to the tools. */
export async function GET(_: Request, { params }: { params: Promise<{ locale: string }> }) { const { locale } = await params; return new Response(null, { status: 308, headers: { location: `/${hasLocale(routing.locales, locale) ? locale : routing.defaultLocale}/tools` } }); }
