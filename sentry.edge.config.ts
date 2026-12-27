// Sentry (edge/middleware). Inerte sin NEXT_PUBLIC_SENTRY_DSN. Ver F7.
import * as Sentry from "@sentry/nextjs";
import { SERVER_INIT } from "@/lib/observability/sentry-servidor";

Sentry.init({ ...SERVER_INIT });
