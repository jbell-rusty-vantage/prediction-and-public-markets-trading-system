import { getConfig, type PolymarketConfig } from "polymarket-config";
import {
  eventByIdInputSchema,
  eventBySlugInputSchema,
  listEventsInputSchema,
  type Event,
  type EventByIdInput,
  type EventBySlugInput,
  type ListEventsInput,
  type ParsedListEventsInput,
  type ParsedListMarketsInput,
} from "polymarket-schemas";
import { extractItems } from "../../core/json.js";
import { type QueryParams } from "../../core/rate-limiter.js";
import { normalizeEvent } from "../../normalizers/gamma.js";
import { gammaGet } from "./http.js";

export function paginationParams(
  input: ParsedListEventsInput | ParsedListMarketsInput,
): QueryParams {
  return {
    limit: input.limit,
    offset: input.offset,
    after_cursor: input.after_cursor ?? input.cursor,
    order: input.order,
    ascending: input.ascending,
  };
}

export async function listEvents(
  input: ListEventsInput = {},
  config: PolymarketConfig = getConfig(),
): Promise<Event[]> {
  const parsed = listEventsInputSchema.parse(input);
  const raw = await gammaGet<unknown>(
    config,
    (parsed.after_cursor ?? parsed.cursor) ? "/events/keyset" : "/events",
    {
      ...paginationParams(parsed),
      active: parsed.active,
      closed: parsed.closed,
      archived: parsed.archived,
      tag_id: parsed.tag_id,
      tag_slug: parsed.tag_slug ?? parsed.category,
      slug: parsed.slug,
      title_search: parsed.title_search,
      include_chat: parsed.include_chat,
      include_template: parsed.include_template,
    },
  );

  return extractItems(raw).map(normalizeEvent);
}

// TODO move to surfaces/gamma/events.ts.
export async function getEventById(
  input: EventByIdInput,
  config: PolymarketConfig = getConfig(),
): Promise<Event> {
  const parsed = eventByIdInputSchema.parse(input);
  const raw = await gammaGet<unknown>(
    config,
    `/events/${encodeURIComponent(String(parsed.id))}`,
    {
      include_chat: parsed.include_chat,
      include_template: parsed.include_template,
    },
  );

  return normalizeEvent(raw);
}

// TODO move to surfaces/gamma/events.ts.
export async function getEventBySlug(
  input: EventBySlugInput,
  config: PolymarketConfig = getConfig(),
): Promise<Event> {
  const parsed = eventBySlugInputSchema.parse(input);
  const raw = await gammaGet<unknown>(
    config,
    `/events/slug/${encodeURIComponent(parsed.slug)}`,
    {
      include_chat: parsed.include_chat,
      include_template: parsed.include_template,
    },
  );

  return normalizeEvent(raw);
}
