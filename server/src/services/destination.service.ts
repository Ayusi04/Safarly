import type {
  Coordinates,
  Destination,
  DestinationAttraction,
  DestinationSearchResult,
  GeocodeLocationResult,
  NearbyCategory,
  NearbyDiscoveryResult,
  NearbyPlace,
  PlannerBudgetTier,
  RecommendationGroups,
  ReverseGeocodeResult,
  TravelStyleCategory,
  TravelStyleId,
} from '../../../shared/types/index.js';
import { env, isGoogleMapsServerConfigured } from '../config/env.js';
import { CURATED_DESTINATIONS, TRAVEL_STYLES } from '../data/destinations.data.js';
import { getLiveWeather } from './weather.service.js';
import { AppError } from '../utils/AppError.js';
import { estimateTravelMinutesFromKm, haversineKm, isValidIndiaCoordinates } from '../utils/geo.js';

interface CachedValue<T> {
  value: T;
  expiresAt: number;
}

interface WikiSummaryValue {
  thumbnailUrl: string | null;
  extract: string | null;
}

const wikiSummaryCache = new Map<string, CachedValue<WikiSummaryValue>>();
const liveSearchCache = new Map<string, CachedValue<Destination[]>>();
const liveDetailCache = new Map<string, Destination>();
const nearbyPoiCache = new Map<string, CachedValue<DestinationAttraction[]>>();
const nearbyDiscoveryCache = new Map<string, CachedValue<NearbyDiscoveryResult>>();

const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const NEARBY_CACHE_TTL_MS = 1000 * 60 * 10; // 10 minutes

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function fuzzyWordMatch(token: string, candidate: string): number {
  if (!token || !candidate) return 0;
  if (candidate === token) return 100;
  if (candidate.startsWith(token)) return 85;
  if (candidate.includes(token)) return 70;
  if (token.length >= 4) {
    const words = candidate.split(' ');
    for (const word of words) {
      if (word.startsWith(token)) return 80;
      if (Math.abs(word.length - token.length) <= 1) {
        const dist = levenshtein(token, word);
        if (dist === 1) return 60;
        if (dist === 2 && token.length >= 7 && word.length >= 6) return 45;
      }
    }
  }
  return 0;
}

function scoreDestinationMatch(dest: Destination, rawQuery: string): number {
  const q = normalizeText(rawQuery);
  if (!q) return dest.popularityScore;

  const tokens = q.split(' ').filter(Boolean);
  const name = normalizeText(dest.name);
  const state = normalizeText(dest.state);
  const region = normalizeText(dest.region);
  const aliases = dest.aliases.map(normalizeText);
  const keywords = dest.searchKeywords.map(normalizeText);
  const tags = dest.tags.map(normalizeText);
  const attractionNames = dest.attractions.map((a) => normalizeText(a.name));
  const tagline = normalizeText(dest.tagline);

  let score = 0;

  if (name === q) score += 220;
  else if (name.startsWith(q)) score += 170;
  else if (name.includes(q)) score += 130;

  if (state === q) score += 120;
  else if (state.startsWith(q)) score += 95;
  else if (state.includes(q)) score += 75;

  for (const alias of aliases) {
    if (alias === q) score += 180;
    else if (alias.startsWith(q)) score += 140;
    else if (alias.includes(q)) score += 105;
  }

  for (const attr of attractionNames) {
    if (attr === q) score += 150;
    else if (attr.includes(q)) score += 100;
  }

  let tokenMatches = 0;
  for (const token of tokens) {
    let bestForToken = 0;
    bestForToken = Math.max(bestForToken, fuzzyWordMatch(token, name) * 1.4);
    bestForToken = Math.max(bestForToken, fuzzyWordMatch(token, state) * 1.0);
    bestForToken = Math.max(bestForToken, fuzzyWordMatch(token, region) * 0.7);
    for (const alias of aliases) {
      bestForToken = Math.max(bestForToken, fuzzyWordMatch(token, alias) * 1.25);
    }
    for (const attr of attractionNames) {
      bestForToken = Math.max(bestForToken, fuzzyWordMatch(token, attr) * 1.1);
    }
    for (const kw of keywords) {
      bestForToken = Math.max(bestForToken, fuzzyWordMatch(token, kw) * 0.85);
    }
    for (const tag of tags) {
      bestForToken = Math.max(bestForToken, fuzzyWordMatch(token, tag) * 0.8);
    }
    if (tagline.includes(token)) {
      bestForToken = Math.max(bestForToken, 40);
    }
    if (bestForToken > 0) {
      tokenMatches += 1;
      score += bestForToken;
    }
  }

  if (tokens.length > 1 && tokenMatches === tokens.length) {
    score += 60;
  }

  if (score === 0) return 0;
  return score + dest.popularityScore * 0.15;
}

async function fetchWikipediaSummary(title: string): Promise<WikiSummaryValue> {
  const cached = wikiSummaryCache.get(title);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);
  try {
    const encoded = encodeURIComponent(title.replace(/\s+/g, '_'));
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SafarlyTravelApp/1.0 (https://safarly.in)',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const empty: WikiSummaryValue = { thumbnailUrl: null, extract: null };
      wikiSummaryCache.set(title, { value: empty, expiresAt: Date.now() + 1000 * 60 * 30 });
      return empty;
    }
    const json = (await res.json()) as {
      thumbnail?: { source?: string };
      extract?: string;
    };
    const val: WikiSummaryValue = {
      thumbnailUrl: json.thumbnail?.source ?? null,
      extract: json.extract ?? null,
    };
    wikiSummaryCache.set(title, { value: val, expiresAt: Date.now() + CACHE_TTL_MS });
    return val;
  } catch {
    return { thumbnailUrl: null, extract: null };
  } finally {
    clearTimeout(timer);
  }
}

async function enrichDestinationImage(dest: Destination): Promise<Destination> {
  if (!dest.wikipediaTitle) return dest;
  const summary = await fetchWikipediaSummary(dest.wikipediaTitle);
  if (summary.thumbnailUrl) {
    return {
      ...dest,
      imageUrl: summary.thumbnailUrl,
      imageAttribution: { source: 'Wikimedia Commons / Wikipedia' },
    };
  }
  return dest;
}

interface NominatimResult {
  place_id: number;
  osm_type?: string;
  osm_id?: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  addresstype?: string;
  address?: {
    neighbourhood?: string;
    suburb?: string;
    city_district?: string;
    road?: string;
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    state_district?: string;
    state?: string;
    country?: string;
    country_code?: string;
  };
}

function inferRegionFromState(state: string): Destination['region'] {
  const s = state.toLowerCase();
  if (/(himachal|uttarakhand|jammu|kashmir|ladakh|punjab|haryana|delhi|uttar pradesh|chandigarh)/.test(s)) {
    return 'North';
  }
  if (/(kerala|karnataka|tamil nadu|andhra|telangana|puducherry|andaman|lakshadweep)/.test(s)) {
    return 'South';
  }
  if (/(sikkim|meghalaya|assam|arunachal|nagaland|manipur|mizoram|tripura)/.test(s)) {
    return 'Northeast';
  }
  if (/(west bengal|odisha|bihar|jharkhand)/.test(s)) {
    return 'East';
  }
  if (/(madhya pradesh|chhattisgarh)/.test(s)) {
    return 'Central';
  }
  return 'West';
}

function extractPlaceAndState(item: NominatimResult, fallbackName: string): {
  locality?: string;
  placeName: string;
  stateName: string;
} {
  const locality =
    item.address?.neighbourhood ||
    item.address?.suburb ||
    item.address?.city_district ||
    item.address?.road ||
    undefined;
  const placeName =
    item.address?.city ||
    item.address?.town ||
    item.address?.village ||
    item.address?.municipality ||
    item.address?.state_district ||
    item.display_name.split(',')[0]?.trim() ||
    fallbackName;
  const stateName =
    item.address?.state ||
    item.address?.state_district ||
    item.address?.country ||
    'India';
  return { locality, placeName, stateName };
}

function buildLiveDestination(
  id: string,
  placeName: string,
  stateName: string,
  coords: Coordinates,
  kind: string,
  wiki: WikiSummaryValue,
  providerLabel: string,
): Destination {
  const dest: Destination = {
    id,
    name: placeName,
    state: stateName,
    region: inferRegionFromState(stateName),
    tagline: `${placeName}, ${stateName} — verified location via ${providerLabel}`,
    description:
      wiki.extract ||
      `${placeName} is located in ${stateName}, India. Build a custom AI itinerary to explore verified stops, routes, and local highlights.`,
    tags: ['india', kind || 'destination'],
    styles: ['hidden-gems'],
    aliases: [],
    searchKeywords: [placeName, stateName],
    budgetTier: 'budget',
    avgDailyBudgetMinINR: 1500,
    avgDailyBudgetMaxINR: 3500,
    idealDurationDays: { min: 2, max: 3 },
    bestMonths: ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'],
    bestTimeSummary: 'Check local seasonal & live weather conditions before planning',
    highlights: [`Explore ${placeName}`, `${stateName} local culture & food`],
    attractions: [],
    travelTips: [
      `Location verified via ${providerLabel}. Generate an AI trip plan for day-by-day transport and cost details.`,
    ],
    coordinates: coords,
    imageUrl: wiki.thumbnailUrl || '/images/northeast.jpg',
    wikipediaTitle: placeName,
    imageAttribution: wiki.thumbnailUrl
      ? { source: `${providerLabel} & Wikimedia Commons` }
      : { source: providerLabel },
    popularityScore: 60,
    sourceType: 'live-osm-wiki',
  };
  liveDetailCache.set(dest.id, dest);
  return dest;
}

async function lookupLiveIndianDestinations(query: string): Promise<{
  results: Destination[];
  error: string | null;
}> {
  const key = normalizeText(query);
  if (key.length < 3) return { results: [], error: null };

  const cached = liveSearchCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { results: cached.value, error: null };
  }

  // Optional Google Places / Geocoding server provider when configured
  if (isGoogleMapsServerConfigured) {
    const gController = new AbortController();
    const gTimer = setTimeout(() => gController.abort(), 2400);
    try {
      const gUrl = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      gUrl.searchParams.set('address', query);
      gUrl.searchParams.set('components', 'country:IN');
      gUrl.searchParams.set('key', env.GOOGLE_MAPS_SERVER_API_KEY);
      const gRes = await fetch(gUrl.toString(), { signal: gController.signal });
      if (gRes.ok) {
        const gJson = (await gRes.json()) as {
          status: string;
          results?: {
            place_id: string;
            formatted_address: string;
            geometry?: { location?: { lat: number; lng: number } };
            address_components?: { long_name: string; types: string[] }[];
          }[];
        };
        if (gJson.status === 'OK' && Array.isArray(gJson.results) && gJson.results.length > 0) {
          const results: Destination[] = [];
          const seen = new Set<string>();
          for (const item of gJson.results.slice(0, 4)) {
            const loc = item.geometry?.location;
            if (!loc || !isValidIndiaCoordinates(loc)) continue;
            const cityComp = item.address_components?.find(
              (c) =>
                c.types.includes('locality') ||
                c.types.includes('administrative_area_level_2') ||
                c.types.includes('sublocality'),
            );
            const stateComp = item.address_components?.find((c) =>
              c.types.includes('administrative_area_level_1'),
            );
            const placeName = cityComp?.long_name || item.formatted_address.split(',')[0]?.trim() || query;
            const stateName = stateComp?.long_name || 'India';
            const dedupeKey = `${normalizeText(placeName)}:${normalizeText(stateName)}`;
            if (seen.has(dedupeKey)) continue;
            seen.add(dedupeKey);
            if (CURATED_DESTINATIONS.some((d) => normalizeText(d.name) === normalizeText(placeName))) {
              continue;
            }
            const slug = normalizeText(placeName).replace(/\s+/g, '-') || 'place';
            const id = `live-${slug}-${encodeURIComponent(item.place_id).slice(0, 18)}`;
            const wiki = await fetchWikipediaSummary(placeName);
            results.push(
              buildLiveDestination(id, placeName, stateName, loc, 'destination', wiki, 'Google Maps India'),
            );
          }
          if (results.length > 0) {
            liveSearchCache.set(key, { value: results, expiresAt: Date.now() + 1000 * 60 * 30 });
            return { results, error: null };
          }
        }
      }
    } catch {
      // Fall through cleanly to Nominatim OpenStreetMap
    } finally {
      clearTimeout(gTimer);
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);

  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', query);
    url.searchParams.set('countrycodes', 'in');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '6');

    const res = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SafarlyTravelApp/1.0 (https://safarly.in)',
      },
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        results: [],
        error: `Live India geocoder returned HTTP ${res.status}. Showing curated matches only.`,
      };
    }

    const items = (await res.json()) as NominatimResult[];
    const seenKeys = new Set<string>();
    const acceptedCoords: Coordinates[] = [];
    const results: Destination[] = [];

    for (const item of items) {
      const lat = Number.parseFloat(item.lat);
      const lng = Number.parseFloat(item.lon);
      const coords = { lat, lng };
      if (!isValidIndiaCoordinates(coords)) continue;

      const { placeName, stateName } = extractPlaceAndState(item, query);
      if (/\b(subdistrict|tehsil|taluk|taluka|mandal|division|block)\b/i.test(placeName)) {
        continue;
      }
      const dedupeKey = `${normalizeText(placeName)}:${normalizeText(stateName)}`;
      if (seenKeys.has(dedupeKey)) continue;

      // Reject redundant near-identical coordinates (< 15 km) within the live list
      if (acceptedCoords.some((c) => haversineKm(c, coords) < 15)) continue;

      const alreadyCurated = CURATED_DESTINATIONS.some(
        (d) =>
          normalizeText(d.name) === normalizeText(placeName) ||
          haversineKm(d.coordinates, coords) < 12,
      );
      if (alreadyCurated) continue;

      seenKeys.add(dedupeKey);
      acceptedCoords.push(coords);

      const slug = normalizeText(placeName).replace(/\s+/g, '-') || 'place';
      const id = `live-${slug}-${item.place_id}`;
      const wiki = await fetchWikipediaSummary(placeName);
      results.push(
        buildLiveDestination(
          id,
          placeName,
          stateName,
          coords,
          item.addresstype || item.type || 'destination',
          wiki,
          'OpenStreetMap India',
        ),
      );
    }

    liveSearchCache.set(key, { value: results, expiresAt: Date.now() + 1000 * 60 * 30 });
    return { results, error: null };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      results: [],
      error: isAbort
        ? 'Live India place lookup timed out. Showing curated Indian destinations.'
        : 'Live India place search is temporarily unavailable.',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWikipediaNearbyAttractions(
  center: Coordinates,
  cityName: string,
): Promise<DestinationAttraction[]> {
  const cacheKey = `${center.lat.toFixed(2)},${center.lng.toFixed(2)}`;
  const cached = nearbyPoiCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);

  try {
    const geoUrl = new URL('https://en.wikipedia.org/w/api.php');
    geoUrl.searchParams.set('action', 'query');
    geoUrl.searchParams.set('list', 'geosearch');
    geoUrl.searchParams.set('gscoord', `${center.lat}|${center.lng}`);
    geoUrl.searchParams.set('gsradius', '10000');
    geoUrl.searchParams.set('gslimit', '25');
    geoUrl.searchParams.set('format', 'json');

    const geoRes = await fetch(geoUrl.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SafarlyTravelApp/1.0 (https://safarly.in)',
      },
      signal: controller.signal,
    });
    if (!geoRes.ok) return [];

    const geoJson = (await geoRes.json()) as {
      query?: {
        geosearch?: {
          pageid: number;
          title: string;
          lat: number;
          lon: number;
          dist: number;
        }[];
      };
    };

    const nonTouristRegex =
      /(district|constituency|municipal|corporation|ward no|subdivision|tehsil|taluk|rape|murder|assault|killing|massacre|bombing|blast|crash|accident|derailment|suicide|riot|curfew|protest|scam|arrest|verdict|convicted|election|vidhan sabha|lok sabha|covid|pandemic|landslide|earthquake|death of|shooting)/i;

    const rawHits = (geoJson.query?.geosearch ?? []).filter((hit) => {
      const nTitle = normalizeText(hit.title);
      const nCity = normalizeText(cityName);
      if (nCity && nTitle === nCity) return false;
      if (/^(19|20)\d{2}\b/.test(hit.title.trim())) return false;
      if (nonTouristRegex.test(hit.title)) return false;
      return Number.isFinite(hit.lat) && Number.isFinite(hit.lon);
    });

    if (rawHits.length === 0) {
      nearbyPoiCache.set(cacheKey, { value: [], expiresAt: Date.now() + CACHE_TTL_MS });
      return [];
    }

    const pageIds = rawHits.slice(0, 18).map((h) => String(h.pageid)).join('|');
    const detailUrl = new URL('https://en.wikipedia.org/w/api.php');
    detailUrl.searchParams.set('action', 'query');
    detailUrl.searchParams.set('pageids', pageIds);
    detailUrl.searchParams.set('prop', 'pageimages|extracts');
    detailUrl.searchParams.set('pithumbsize', '560');
    detailUrl.searchParams.set('exintro', '1');
    detailUrl.searchParams.set('explaintext', '1');
    detailUrl.searchParams.set('exsentences', '2');
    detailUrl.searchParams.set('format', 'json');

    const detailRes = await fetch(detailUrl.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SafarlyTravelApp/1.0 (https://safarly.in)',
      },
      signal: controller.signal,
    });

    const pagesMap: Record<string, { extract?: string; thumbnail?: { source?: string } }> =
      detailRes.ok
        ? ((
            (await detailRes.json()) as {
              query?: {
                pages?: Record<string, { extract?: string; thumbnail?: { source?: string } }>;
              };
            }
          ).query?.pages ?? {})
        : {};

    const cleanHits = rawHits.filter((hit) => {
      const extract = pagesMap[String(hit.pageid)]?.extract ?? '';
      return !nonTouristRegex.test(extract);
    });

    const results: DestinationAttraction[] = cleanHits.slice(0, 8).map((hit) => {
      const page = pagesMap[String(hit.pageid)];
      const t = hit.title.toLowerCase();
      let category = 'Landmark & Sightseeing';
      if (/(temple|church|mosque|monastery|pagoda|masjid|gurudwara|shrine|mandir)/.test(t)) {
        category = 'Spiritual & Heritage';
      } else if (/(museum|gallery|palace|fort|memorial|monument)/.test(t)) {
        category = 'Heritage & Museum';
      } else if (/(park|garden|zoo|lake|falls|waterfall|hill|peak|tea|beach|caves)/.test(t)) {
        category = 'Nature & Viewpoint';
      } else if (/(cafe|bakery|restaurant|coffee|market|bazaar)/.test(t)) {
        category = 'Food & Local Culture';
      } else if (/(station|railway|bridge|ghat)/.test(t)) {
        category = 'Iconic Transit & Landmark';
      }

      const rawExtract = page?.extract?.trim();
      const summary =
        rawExtract && rawExtract.length > 20
          ? rawExtract.slice(0, 220) + (rawExtract.length > 220 ? '…' : '')
          : `Verified ${cityName} landmark approximately ${(hit.dist / 1000).toFixed(1)} km from city centre.`;

      return {
        name: hit.title,
        summary,
        category,
        location: `${cityName} (${hit.lat.toFixed(4)}, ${hit.lon.toFixed(4)})`,
        imageUrl: page?.thumbnail?.source ?? null,
        coordinates: { lat: hit.lat, lng: hit.lon },
        estimatedTimeMinutes: 60,
        entryFeeINR: 0,
        source: 'wikipedia',
      };
    });

    nearbyPoiCache.set(cacheKey, { value: results, expiresAt: Date.now() + CACHE_TTL_MS });
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function attachSequentialDistances(attractions: DestinationAttraction[]): DestinationAttraction[] {
  return attractions.map((attr, idx) => {
    if (idx === 0) {
      return { ...attr, distanceFromPrevKm: 0 };
    }
    const prev = attractions[idx - 1];
    return {
      ...attr,
      distanceFromPrevKm: haversineKm(prev.coordinates, attr.coordinates),
    };
  });
}

async function hydrateAttractionDetails(
  dest: Destination,
): Promise<DestinationAttraction[]> {
  const baseAttractions: DestinationAttraction[] = dest.attractions.map((a) => ({
    ...a,
    location: a.location || `${dest.name}, ${dest.state}`,
    source: a.source ?? 'curated',
  }));

  // Enrich curated attractions with real Wikimedia thumbnails when missing (fast parallel lookup)
  const enrichedCurated = await Promise.all(
    baseAttractions.map(async (attr) => {
      if (attr.imageUrl) return attr;
      const lookupName = attr.name.split('&')[0]?.trim() || attr.name;
      const wiki = await fetchWikipediaSummary(lookupName);
      return {
        ...attr,
        imageUrl: wiki.thumbnailUrl ?? null,
      };
    }),
  );

  // Merge verified Wikipedia GeoSearch landmarks/POIs if curated list has < 6 pins (e.g., live destinations)
  let merged = [...enrichedCurated];
  if (merged.length < 6) {
    const nearby = await fetchWikipediaNearbyAttractions(dest.coordinates, dest.name);
    for (const poi of nearby) {
      const duplicate = merged.some(
        (existing) =>
          normalizeText(existing.name) === normalizeText(poi.name) ||
          normalizeText(existing.name).includes(normalizeText(poi.name)) ||
          normalizeText(poi.name).includes(normalizeText(existing.name)) ||
          haversineKm(existing.coordinates, poi.coordinates) < 0.35,
      );
      if (!duplicate) {
        merged.push(poi);
      }
      if (merged.length >= 8) break;
    }
  }

  return attachSequentialDistances(merged);
}

export function getTravelStyles(): TravelStyleCategory[] {
  return TRAVEL_STYLES;
}

export async function listDestinations(filters?: {
  region?: string;
  budgetTier?: string;
  style?: string;
  q?: string;
}): Promise<Destination[]> {
  let items = [...CURATED_DESTINATIONS];

  if (filters?.q?.trim()) {
    const search = await searchDestinations(filters.q.trim(), 20);
    items = search.results;
  }

  if (filters?.region && filters.region !== 'All') {
    items = items.filter((d) => d.region.toLowerCase() === filters.region!.toLowerCase());
  }

  if (filters?.budgetTier && filters.budgetTier !== 'all') {
    if (filters.budgetTier === 'ultra-budget') {
      items = items.filter((d) => d.avgDailyBudgetMinINR <= 1600);
    } else {
      items = items.filter((d) => d.budgetTier === filters.budgetTier);
    }
  }

  if (filters?.style && filters.style !== 'all') {
    items = items.filter((d) => d.styles.includes(filters.style as TravelStyleId));
  }

  const enriched = await Promise.all(items.slice(0, 18).map((d) => enrichDestinationImage(d)));
  return [...enriched, ...items.slice(18)];
}

export async function searchDestinations(
  query: string,
  limit = 10,
): Promise<DestinationSearchResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    const top = [...CURATED_DESTINATIONS]
      .sort((a, b) => b.popularityScore - a.popularityScore)
      .slice(0, limit);
    const enriched = await Promise.all(top.map((d) => enrichDestinationImage(d)));
    return {
      query: trimmed,
      results: enriched,
      hasLiveFallback: false,
      liveSearchError: null,
    };
  }

  const scored = CURATED_DESTINATIONS.map((dest) => ({
    dest,
    score: scoreDestinationMatch(dest, trimmed),
  }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.dest);

  const nq = normalizeText(trimmed);
  const hasExactCuratedMatch = scored.some(
    (d) =>
      normalizeText(d.name) === nq ||
      d.aliases.some((a) => normalizeText(a) === nq),
  );

  let hasLiveFallback = false;
  let liveSearchError: string | null = null;
  let combined = scored;

  if (!hasExactCuratedMatch && scored.length < 3 && trimmed.length >= 3) {
    const live = await lookupLiveIndianDestinations(trimmed);
    liveSearchError = live.error;
    if (live.results.length > 0) {
      const dedupedLive = live.results.filter(
        (liveItem) =>
          !scored.some(
            (existing) =>
              haversineKm(existing.coordinates, liveItem.coordinates) < 12 ||
              normalizeText(existing.name) === normalizeText(liveItem.name) ||
              normalizeText(existing.name).includes(normalizeText(liveItem.name)),
          ),
      );
      if (dedupedLive.length > 0) {
        hasLiveFallback = true;
        const exactLive = dedupedLive.filter((l) => normalizeText(l.name) === nq);
        const otherLive = dedupedLive.filter((l) => normalizeText(l.name) !== nq);
        combined = [...exactLive, ...scored, ...otherLive].slice(0, limit);
      }
    }
  }

  const enriched = await Promise.all(combined.map((d) => enrichDestinationImage(d)));
  return {
    query: trimmed,
    results: enriched,
    hasLiveFallback,
    liveSearchError,
  };
}

export async function getDestinationById(id: string): Promise<Destination | null> {
  const curated = CURATED_DESTINATIONS.find((d) => d.id === id);
  let target: Destination | null = curated ? await enrichDestinationImage(curated) : null;

  if (!target) {
    const cachedLive = liveDetailCache.get(id);
    if (cachedLive) {
      target = cachedLive;
    } else if (id.startsWith('live-')) {
      // Deterministic recovery after server restarts from slug: e.g., live-darbhanga-123456
      const parts = id.split('-');
      const slugName = parts.slice(1, -1).join(' ').trim();
      if (slugName.length >= 2) {
        const search = await lookupLiveIndianDestinations(slugName);
        target = search.results.find((r) => r.id === id) ?? search.results[0] ?? null;
      }
    }
  }

  if (!target) return null;

  const [attractions, liveWeather] = await Promise.all([
    hydrateAttractionDetails(target),
    getLiveWeather(target.coordinates),
  ]);

  return {
    ...target,
    attractions,
    liveWeather,
  };
}

export async function reverseGeocodeIndia(
  lat: number,
  lng: number,
): Promise<ReverseGeocodeResult> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new AppError('Invalid latitude or longitude coordinates.', 400, 'INVALID_COORDINATES');
  }

  const coords: Coordinates = { lat, lng };
  const inBounds = isValidIndiaCoordinates(coords);

  let nearestCurated: Destination | null = null;
  let nearestDist = Infinity;
  for (const dest of CURATED_DESTINATIONS) {
    const d = haversineKm(coords, dest.coordinates);
    if (d < nearestDist) {
      nearestDist = d;
      nearestCurated = dest;
    }
  }

  // Optional Google Reverse Geocoding if server key is configured
  if (isGoogleMapsServerConfigured) {
    const gController = new AbortController();
    const gTimer = setTimeout(() => gController.abort(), 2400);
    try {
      const gUrl = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      gUrl.searchParams.set('latlng', `${lat},${lng}`);
      gUrl.searchParams.set('key', env.GOOGLE_MAPS_SERVER_API_KEY);
      const gRes = await fetch(gUrl.toString(), { signal: gController.signal });
      if (gRes.ok) {
        const gJson = (await gRes.json()) as {
          status: string;
          results?: {
            formatted_address: string;
            address_components?: { long_name: string; short_name: string; types: string[] }[];
          }[];
        };
        const first = gJson.results?.[0];
        if (gJson.status === 'OK' && first) {
          const country = first.address_components?.find((c) => c.types.includes('country'));
          const cityComp = first.address_components?.find(
            (c) =>
              c.types.includes('locality') ||
              c.types.includes('administrative_area_level_2'),
          );
          const stateComp = first.address_components?.find((c) =>
            c.types.includes('administrative_area_level_1'),
          );
          const localityComp = first.address_components?.find(
            (c) =>
              c.types.includes('sublocality_level_1') ||
              c.types.includes('sublocality') ||
              c.types.includes('neighborhood'),
          );
          const inIndia = country ? country.short_name === 'IN' : inBounds;
          const city = cityComp?.long_name || (inIndia ? nearestCurated?.name : undefined) || 'Unknown City';
          const state = stateComp?.long_name || country?.long_name || (inIndia ? 'India' : '');
          const matched =
            inIndia && nearestCurated && nearestDist <= 90
              ? await enrichDestinationImage(nearestCurated)
              : null;
          return {
            locality: localityComp?.long_name,
            city,
            state,
            displayName: first.formatted_address,
            inIndia,
            coordinates: coords,
            matchedDestination: matched,
            provider: 'google',
          };
        }
      }
    } catch {
      // Fall back to Nominatim
    } finally {
      clearTimeout(gTimer);
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);

  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', String(lat));
    url.searchParams.set('lon', String(lng));
    url.searchParams.set('zoom', '14');
    url.searchParams.set('addressdetails', '1');

    const res = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'SafarlyTravelApp/1.0 (https://safarly.in)',
      },
      signal: controller.signal,
    });

    if (res.ok) {
      const json = (await res.json()) as NominatimResult;
      const inIndia = json.address?.country_code
        ? json.address.country_code.toLowerCase() === 'in'
        : inBounds;
      const { locality, placeName, stateName } = extractPlaceAndState(
        json,
        inIndia && nearestCurated ? nearestCurated.name : 'Current Location',
      );

      let matched: Destination | null = null;
      if (inIndia) {
        if (nearestCurated && nearestDist <= 75) {
          matched = await enrichDestinationImage(nearestCurated);
        } else {
          const liveSearch = await lookupLiveIndianDestinations(`${placeName}, ${stateName}`);
          matched = liveSearch.results[0] ?? null;
        }
      }

      return {
        locality,
        city: placeName,
        state: stateName,
        displayName: json.display_name || [locality, placeName, stateName].filter(Boolean).join(', '),
        inIndia,
        coordinates: coords,
        matchedDestination: matched,
        provider: 'nominatim',
      };
    }
  } catch {
    // Graceful fallback if coordinates are inside India and near a curated hub
  } finally {
    clearTimeout(timer);
  }

  if (inBounds && nearestCurated && nearestDist <= 120) {
    const enriched = await enrichDestinationImage(nearestCurated);
    return {
      city: enriched.name,
      state: enriched.state,
      displayName: `${enriched.name}, ${enriched.state} (nearest curated hub, ~${Math.round(nearestDist)} km)`,
      inIndia: true,
      coordinates: coords,
      matchedDestination: enriched,
      provider: 'nearest-curated',
    };
  }

  throw new AppError(
    inBounds
      ? 'Could not resolve your city name from coordinates right now. Your GPS coordinates are still active on the map.'
      : 'Could not resolve the address for these coordinates right now. Your GPS coordinates are still active on the map.',
    503,
    'REVERSE_GEOCODE_UNAVAILABLE',
  );
}

interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function classifyOverpassElement(tags: Record<string, string>): {
  category: NearbyCategory;
  subcategory: string;
  estimatedTimeMinutes: number;
  matchingTags: string[];
} | null {
  const name = tags.name?.trim();
  if (!name) return null;

  if (
    tags.railway === 'station' ||
    tags.railway === 'halt' ||
    tags.station === 'subway' ||
    tags.amenity === 'bus_station' ||
    tags.amenity === 'ferry_terminal' ||
    tags.aeroway === 'aerodrome'
  ) {
    const subcategory =
      tags.aeroway === 'aerodrome'
        ? 'Airport'
        : tags.station === 'subway'
          ? 'Metro Station'
          : tags.amenity === 'bus_station'
            ? 'Bus Stand / Terminal'
            : tags.amenity === 'ferry_terminal'
              ? 'Ferry / Boat Jetty'
              : 'Railway Station';
    return {
      category: 'transport',
      subcategory,
      estimatedTimeMinutes: 15,
      matchingTags: ['transit', 'transport'],
    };
  }

  if (tags.amenity === 'restaurant' || tags.amenity === 'cafe' || tags.amenity === 'fast_food') {
    const cuisine = tags.cuisine ? ` (${tags.cuisine.split(';')[0]?.replace(/_/g, ' ')})` : '';
    const base = tags.amenity === 'cafe' ? 'Café' : tags.amenity === 'fast_food' ? 'Quick Eats' : 'Restaurant';
    return {
      category: 'restaurant',
      subcategory: `${base}${cuisine}`,
      estimatedTimeMinutes: 45,
      matchingTags: ['food', 'local-food', 'markets'],
    };
  }

  if (
    tags.tourism === 'hotel' ||
    tags.tourism === 'guest_house' ||
    tags.tourism === 'hostel' ||
    tags.tourism === 'resort' ||
    tags.tourism === 'homestay'
  ) {
    const labelMap: Record<string, string> = {
      hotel: 'Hotel',
      guest_house: 'Guesthouse',
      hostel: 'Hostel',
      resort: 'Resort',
      homestay: 'Homestay',
    };
    return {
      category: 'hotel',
      subcategory: labelMap[tags.tourism] || 'Stay',
      estimatedTimeMinutes: 30,
      matchingTags: ['stay', 'relaxation'],
    };
  }

  if (
    tags.tourism === 'attraction' ||
    tags.tourism === 'museum' ||
    tags.tourism === 'viewpoint' ||
    tags.tourism === 'gallery' ||
    tags.tourism === 'theme_park' ||
    tags.historic ||
    tags.leisure === 'park' ||
    tags.leisure === 'garden'
  ) {
    const matchingTags = ['sightseeing', 'photography'];
    let subcategory = 'Attraction & Landmark';
    if (tags.tourism === 'museum' || tags.tourism === 'gallery' || tags.historic) {
      subcategory = tags.historic ? `Historic ${tags.historic.replace(/_/g, ' ')}` : 'Museum & Culture';
      matchingTags.push('heritage', 'culture');
    } else if (tags.tourism === 'viewpoint' || tags.leisure === 'park' || tags.leisure === 'garden') {
      subcategory = tags.tourism === 'viewpoint' ? 'Scenic Viewpoint' : 'Park & Nature';
      matchingTags.push('nature', 'relaxation');
    }
    return {
      category: 'attraction',
      subcategory,
      estimatedTimeMinutes: tags.tourism === 'viewpoint' ? 40 : 75,
      matchingTags,
    };
  }

  return null;
}

async function fetchOverpassNearbyPlaces(
  center: Coordinates,
  radiusMeters: number,
): Promise<NearbyPlace[]> {
  const clampedRadius = Math.max(1500, Math.min(12000, Math.round(radiusMeters)));
  const query = `[out:json][timeout:6];(
    nwr(around:${clampedRadius},${center.lat},${center.lng})["tourism"~"^(attraction|museum|viewpoint|gallery|hotel|guest_house|hostel|resort|homestay)$"]["name"];
    nwr(around:${clampedRadius},${center.lat},${center.lng})["historic"]["name"];
    nwr(around:${clampedRadius},${center.lat},${center.lng})["amenity"~"^(restaurant|cafe|bus_station|ferry_terminal)$"]["name"];
    nwr(around:${clampedRadius},${center.lat},${center.lng})["railway"~"^(station|halt)$"]["name"];
    nwr(around:${clampedRadius},${center.lat},${center.lng})["aeroway"="aerodrome"]["name"];
  );out center 55;`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3800);
  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Accept: 'application/json',
        'User-Agent': 'SafarlyTravelApp/1.0 (https://safarly.in)',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!res.ok) return [];

    const json = (await res.json()) as { elements?: OverpassElement[] };
    const places: NearbyPlace[] = [];
    for (const el of json.elements ?? []) {
      const lat = el.lat ?? el.center?.lat;
      const lng = el.lon ?? el.center?.lon;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !el.tags) continue;

      const classified = classifyOverpassElement(el.tags);
      if (!classified) continue;

      const coords = { lat: lat!, lng: lng! };
      const distanceKm = haversineKm(center, coords);
      const addressParts = [
        el.tags['addr:street'],
        el.tags['addr:suburb'] || el.tags['addr:city'],
      ].filter(Boolean);
      const location =
        addressParts.length > 0
          ? addressParts.join(', ')
          : `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`;

      places.push({
        id: `osm-${el.type}-${el.id}`,
        name: el.tags.name.trim(),
        category: classified.category,
        subcategory: classified.subcategory,
        description:
          el.tags.description ||
          `${classified.subcategory} located ${distanceKm.toFixed(1)} km from your selected point.`,
        location,
        coordinates: coords,
        distanceKm,
        estimatedTravelMin: estimateTravelMinutesFromKm(distanceKm),
        estimatedTimeMinutes: classified.estimatedTimeMinutes,
        imageUrl: null,
        matchingTags: classified.matchingTags,
        source: 'overpass',
      });
    }
    return places;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function classifyCuratedNearbyCategory(categoryText: string): NearbyCategory {
  const lower = categoryText.toLowerCase();
  if (/(restaurant|cafe|café|food|dhaba|bakery|sweet|eatery|dining)/.test(lower)) {
    return 'restaurant';
  }
  if (/(hotel|resort|homestay|stay|hostel)/.test(lower)) {
    return 'hotel';
  }
  if (/(station|railway|airport|bus|jetty|ferry|metro)/.test(lower)) {
    return 'transport';
  }
  return 'attraction';
}

export async function getNearbyPlaces(
  lat: number,
  lng: number,
  radiusKm = 8,
): Promise<NearbyDiscoveryResult> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new AppError('Valid latitude and longitude are required.', 400, 'INVALID_COORDINATES');
  }

  const clampedRadiusKm = Math.max(2, Math.min(25, Math.round(radiusKm)));
  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}:${clampedRadiusKm}`;
  const cached = nearbyDiscoveryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const center: Coordinates = { lat, lng };
  const sourcesUsed: string[] = [];

  // 1. Check nearby curated Indian attractions (fast, verified)
  const curatedMatches: NearbyPlace[] = [];
  for (const dest of CURATED_DESTINATIONS) {
    for (const attr of dest.attractions) {
      const dist = haversineKm(center, attr.coordinates);
      if (dist <= Math.max(clampedRadiusKm, 18)) {
        const cat = classifyCuratedNearbyCategory(attr.category);
        curatedMatches.push({
          id: `curated-${dest.id}-${normalizeText(attr.name).replace(/\s+/g, '-')}`,
          name: attr.name,
          category: cat,
          subcategory: attr.category,
          description: attr.summary,
          location: attr.location || `${dest.name}, ${dest.state}`,
          coordinates: attr.coordinates,
          distanceKm: dist,
          estimatedTravelMin: estimateTravelMinutesFromKm(dist),
          estimatedTimeMinutes: attr.estimatedTimeMinutes || 60,
          imageUrl: attr.imageUrl ?? null,
          matchingTags: dest.styles,
          source: 'curated',
        });
      }
    }
  }
  if (curatedMatches.length > 0) sourcesUsed.push('curated');

  // 2. Fetch Wikipedia GeoSearch landmarks & OpenStreetMap Overpass POIs in parallel
  const [wikiAttrs, osmPlaces] = await Promise.all([
    fetchWikipediaNearbyAttractions(center, ''),
    fetchOverpassNearbyPlaces(center, clampedRadiusKm * 1000),
  ]);

  if (wikiAttrs.length > 0) sourcesUsed.push('wikipedia');
  if (osmPlaces.length > 0) sourcesUsed.push('overpass');

  const wikiPlaces: NearbyPlace[] = wikiAttrs.map((attr) => {
    const dist = haversineKm(center, attr.coordinates);
    const cat = classifyCuratedNearbyCategory(attr.category);
    const tags = ['sightseeing', 'heritage', 'culture', 'photography'];
    if (/nature|park|garden|lake|falls/i.test(attr.category)) tags.push('nature');
    if (/spiritual|temple/i.test(attr.category)) tags.push('spiritual');
    if (/food/i.test(attr.category)) tags.push('food');
    return {
      id: `wiki-${normalizeText(attr.name).replace(/\s+/g, '-')}`,
      name: attr.name,
      category: cat,
      subcategory: attr.category,
      description: attr.summary,
      location: attr.location || `${attr.coordinates.lat.toFixed(4)}, ${attr.coordinates.lng.toFixed(4)}`,
      coordinates: attr.coordinates,
      distanceKm: dist,
      estimatedTravelMin: estimateTravelMinutesFromKm(dist),
      estimatedTimeMinutes: attr.estimatedTimeMinutes || 60,
      imageUrl: attr.imageUrl ?? null,
      matchingTags: tags,
      source: 'wikipedia',
    };
  });

  // Merge with deduplication while preserving category diversity
  const merged: NearbyPlace[] = [];
  const allCandidates = [...curatedMatches, ...wikiPlaces, ...osmPlaces];
  for (const item of allCandidates) {
    const norm = normalizeText(item.name);
    const dup = merged.some(
      (existing) =>
        normalizeText(existing.name) === norm ||
        (existing.category === item.category && haversineKm(existing.coordinates, item.coordinates) < 0.08),
    );
    if (!dup) {
      merged.push(item);
    }
  }

  // Sort by distance and pick balanced caps per category so no single category crowds out the others
  merged.sort((a, b) => a.distanceKm - b.distanceKm);
  const byCategory: Record<NearbyCategory, NearbyPlace[]> = {
    attraction: merged.filter((p) => p.category === 'attraction').slice(0, 12),
    restaurant: merged.filter((p) => p.category === 'restaurant').slice(0, 8),
    hotel: merged.filter((p) => p.category === 'hotel').slice(0, 6),
    transport: merged.filter((p) => p.category === 'transport').slice(0, 6),
  };

  const balanced = [
    ...byCategory.attraction,
    ...byCategory.restaurant,
    ...byCategory.hotel,
    ...byCategory.transport,
  ].sort((a, b) => a.distanceKm - b.distanceKm);

  const result: NearbyDiscoveryResult = {
    center,
    radiusKm: clampedRadiusKm,
    places: balanced,
    sourcesUsed,
  };

  nearbyDiscoveryCache.set(cacheKey, {
    value: result,
    expiresAt: Date.now() + NEARBY_CACHE_TTL_MS,
  });

  return result;
}

export async function geocodePlaceInIndia(
  rawQuery: string,
  nearCoords?: Coordinates | null,
  maxDistanceKm = 85,
  allowGlobal = false,
): Promise<GeocodeLocationResult | null> {
  const query = rawQuery.trim();
  if (query.length < 2) return null;
  const nq = normalizeText(query);

  // 1. Check curated destination & curated attraction names first
  for (const dest of CURATED_DESTINATIONS) {
    if (normalizeText(dest.name) === nq) {
      if (!nearCoords || haversineKm(nearCoords, dest.coordinates) <= maxDistanceKm) {
        return {
          query,
          placeName: dest.name,
          displayName: `${dest.name}, ${dest.state}`,
          state: dest.state,
          coordinates: dest.coordinates,
          provider: 'curated',
        };
      }
    }
    for (const attr of dest.attractions) {
      const na = normalizeText(attr.name);
      const primaryPart = normalizeText(attr.name.split('&')[0] || attr.name);
      if (
        na === nq ||
        na.includes(nq) ||
        nq.includes(na) ||
        (primaryPart.length >= 5 && nq.includes(primaryPart))
      ) {
        if (!nearCoords || haversineKm(nearCoords, attr.coordinates) <= maxDistanceKm) {
          return {
            query,
            placeName: attr.name,
            displayName: attr.location || `${attr.name}, ${dest.name}`,
            state: dest.state,
            coordinates: attr.coordinates,
            provider: 'curated',
          };
        }
      }
    }
  }

  // 2. Optional Google Geocoding
  if (isGoogleMapsServerConfigured) {
    const gController = new AbortController();
    const gTimer = setTimeout(() => gController.abort(), 2000);
    try {
      const gUrl = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      gUrl.searchParams.set('address', query);
      if (!allowGlobal) {
        gUrl.searchParams.set('components', 'country:IN');
      }
      gUrl.searchParams.set('key', env.GOOGLE_MAPS_SERVER_API_KEY);
      const gRes = await fetch(gUrl.toString(), { signal: gController.signal });
      if (gRes.ok) {
        const gJson = (await gRes.json()) as {
          status: string;
          results?: {
            formatted_address: string;
            geometry?: { location?: { lat: number; lng: number } };
            address_components?: { long_name: string; types: string[] }[];
          }[];
        };
        const first = gJson.results?.[0];
        const loc = first?.geometry?.location;
        if (gJson.status === 'OK' && first && loc && (allowGlobal || isValidIndiaCoordinates(loc))) {
          if (!nearCoords || haversineKm(nearCoords, loc) <= maxDistanceKm) {
            const stateComp = first.address_components?.find((c) =>
              c.types.includes('administrative_area_level_1'),
            );
            return {
              query,
              placeName: first.formatted_address.split(',')[0]?.trim() || query,
              displayName: first.formatted_address,
              state: stateComp?.long_name || 'India',
              coordinates: loc,
              provider: 'google',
            };
          }
        }
      }
    } catch {
      // Fall back to Nominatim
    } finally {
      clearTimeout(gTimer);
    }
  }

  // 3. OpenStreetMap Nominatim lookup (India first, optional global fallback for manual testing)
  const runNominatimLookup = async (restrictToIndia: boolean): Promise<GeocodeLocationResult | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2400);
    try {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('q', query);
      if (restrictToIndia) {
        url.searchParams.set('countrycodes', 'in');
      }
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('addressdetails', '1');
      url.searchParams.set('limit', '3');

      if (nearCoords && isValidIndiaCoordinates(nearCoords)) {
        const delta = 0.65;
        url.searchParams.set(
          'viewbox',
          `${nearCoords.lng - delta},${nearCoords.lat + delta},${nearCoords.lng + delta},${nearCoords.lat - delta}`,
        );
      }

      const res = await fetch(url.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'SafarlyTravelApp/1.0 (https://safarly.in)',
        },
        signal: controller.signal,
      });
      if (!res.ok) return null;

      const items = (await res.json()) as NominatimResult[];
      for (const item of items) {
        const lat = Number.parseFloat(item.lat);
        const lng = Number.parseFloat(item.lon);
        const coords = { lat, lng };
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        if (restrictToIndia && !isValidIndiaCoordinates(coords)) continue;
        if (nearCoords && haversineKm(nearCoords, coords) > maxDistanceKm) continue;
        const landmarkLabel = item.display_name.split(',')[0]?.trim();
        const { placeName: cityPlaceName, stateName } = extractPlaceAndState(item, query);
        const isLandmark =
          item.addresstype !== 'city' &&
          item.addresstype !== 'town' &&
          item.addresstype !== 'village' &&
          item.addresstype !== 'state';
        const placeName =
          isLandmark && landmarkLabel && landmarkLabel.length >= 2 ? landmarkLabel : cityPlaceName;
        return {
          query,
          placeName,
          displayName: item.display_name,
          state: stateName,
          coordinates: coords,
          provider: 'nominatim',
        };
      }
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const indiaResult = await runNominatimLookup(true);
  if (indiaResult || !allowGlobal) return indiaResult;
  return runNominatimLookup(false);
}

export async function getRecommendations(params: {
  styles?: TravelStyleId[];
  budgetTier?: PlannerBudgetTier | 'all';
  durationDays?: number;
  month?: string;
  experience?: 'all' | 'first-timer' | 'offbeat' | 'solo' | 'family';
}): Promise<RecommendationGroups> {
  const styles = params.styles ?? [];
  const budgetTier = params.budgetTier ?? 'all';
  const durationDays = params.durationDays;
  const month = params.month && params.month !== 'Any' ? params.month.slice(0, 3) : '';
  const experience = params.experience ?? 'all';

  const scored = CURATED_DESTINATIONS.map((dest) => {
    let score = dest.popularityScore * 0.4;

    if (styles.length > 0) {
      const styleOverlap = styles.filter((s) => dest.styles.includes(s)).length;
      score += styleOverlap * 38;
    }

    if (budgetTier === 'ultra-budget' && dest.avgDailyBudgetMinINR <= 1600) score += 30;
    else if (budgetTier !== 'all' && dest.budgetTier === budgetTier) score += 26;

    if (durationDays && durationDays > 0) {
      if (durationDays >= dest.idealDurationDays.min && durationDays <= dest.idealDurationDays.max) {
        score += 22;
      } else if (Math.abs(durationDays - dest.idealDurationDays.min) <= 1) {
        score += 10;
      }
    }

    if (month && dest.bestMonths.some((m) => m.toLowerCase() === month.toLowerCase())) {
      score += 24;
    }

    if (experience === 'first-timer' && dest.firstTimerFriendly) score += 25;
    if (experience === 'offbeat' && dest.hiddenGem) score += 30;
    if (experience === 'solo' && (dest.budgetTier === 'budget' || dest.styles.includes('spiritual-peaceful'))) {
      score += 18;
    }
    if (experience === 'family' && (dest.firstTimerFriendly || dest.styles.includes('nature-wildlife'))) {
      score += 18;
    }

    return { dest, score };
  })
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.dest);

  const enrichList = (list: Destination[]) => Promise.all(list.map((d) => enrichDestinationImage(d)));

  const [
    personalized,
    trending,
    hiddenGems,
    underBudget,
    weekendGetaways,
    natureEscapes,
    firstTimerFriendly,
  ] = await Promise.all([
    enrichList(scored.slice(0, 8)),
    enrichList(
      CURATED_DESTINATIONS.filter((d) => d.trending).sort((a, b) => b.popularityScore - a.popularityScore).slice(0, 6),
    ),
    enrichList(
      CURATED_DESTINATIONS.filter((d) => d.hiddenGem).sort((a, b) => b.popularityScore - a.popularityScore).slice(0, 6),
    ),
    enrichList(
      CURATED_DESTINATIONS.filter((d) => d.avgDailyBudgetMinINR <= 1700)
        .sort((a, b) => a.avgDailyBudgetMinINR - b.avgDailyBudgetMinINR)
        .slice(0, 6),
    ),
    enrichList(
      CURATED_DESTINATIONS.filter((d) => d.weekendGetaway).sort((a, b) => b.popularityScore - a.popularityScore).slice(0, 6),
    ),
    enrichList(
      CURATED_DESTINATIONS.filter(
        (d) => d.styles.includes('nature-wildlife') || d.styles.includes('mountains-hills'),
      )
        .sort((a, b) => b.popularityScore - a.popularityScore)
        .slice(0, 6),
    ),
    enrichList(
      CURATED_DESTINATIONS.filter((d) => d.firstTimerFriendly)
        .sort((a, b) => b.popularityScore - a.popularityScore)
        .slice(0, 6),
    ),
  ]);

  return {
    personalized,
    trending,
    hiddenGems,
    underBudget,
    weekendGetaways,
    natureEscapes,
    firstTimerFriendly,
  };
}
