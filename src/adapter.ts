/**
 * The tides resource of a tide table source, as a Signal K resource collection
 * of GeoJSON features, one per UTC day. Extremes keep the `{ type, value, time,
 * coefficient }` shape that clients of the earlier sources-based plugin read.
 */
import type { TablePredictor } from "./sources/types.js";

const DAY_MS = 24 * 3600_000;
const HEIGHT_STEP_S = 15 * 60;

export interface TideResourceExtreme {
  type: string;
  value: number;
  time: string;
  coefficient: number | null;
}

/** Heights of a day at a fixed step, the first one at `start`. */
export interface TideHeights {
  start: string;
  /** Seconds between two values. */
  step: number;
  /** Meters above the datum. */
  values: number[];
}

export interface TideFeature {
  type: "Feature";
  geometry: { type: "Point"; coordinates: [number, number] } | null;
  properties: {
    name: string;
    source: string;
    datum: string;
    units: "m";
    date: string;
    extremes: TideResourceExtreme[];
    /** Only when the heights follow the real shape of the tide between turns. */
    heights?: TideHeights;
    heightNow: number | null;
    coefficient: number | null;
    timestamp: string;
  };
}

export type TideResourceCollection = Record<string, TideFeature>;

function resourceId(stationName: string, date: string): string {
  const slug = stationName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `urn:mrn:signalk:uuid:tides:${slug}:${date}`;
}

function heightsOf(predictor: TablePredictor, date: string): TideHeights {
  const start = new Date(`${date}T00:00:00Z`);
  const values = Array.from({ length: DAY_MS / 1000 / HEIGHT_STEP_S }, (_, i) => {
    const time = new Date(start.getTime() + i * HEIGHT_STEP_S * 1000);
    return Math.round(predictor.getWaterLevelAtTime({ time }).level * 100) / 100;
  });
  return { start: start.toISOString(), step: HEIGHT_STEP_S, values };
}

/**
 * A week of tides, from the start of the previous UTC day: the current day of a
 * client east of Greenwich starts there.
 */
export function toResourceCollection(
  predictor: TablePredictor,
  sourceId: string,
  now: Date = new Date(),
): TideResourceCollection {
  const start = new Date(Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`) - DAY_MS);
  const forecast = predictor.getExtremesPrediction({
    start,
    end: new Date(now.getTime() + 7 * DAY_MS),
  });
  const { station } = forecast;
  const today = now.toISOString().slice(0, 10);
  const geometry =
    station.latitude !== undefined && station.longitude !== undefined
      ? { type: "Point" as const, coordinates: [station.longitude, station.latitude] as [number, number] }
      : null;

  const byDay = new Map<string, TideResourceExtreme[]>();
  for (const extreme of forecast.extremes) {
    const time = extreme.time.toISOString();
    const day = time.slice(0, 10);
    const list = byDay.get(day) ?? [];
    list.push({
      type: extreme.label,
      value: extreme.level,
      time,
      coefficient: extreme.coefficient ?? null,
    });
    byDay.set(day, list);
  }

  const collection: TideResourceCollection = {};
  for (const [date, extremes] of byDay) {
    let heightNow: number | null = null;
    if (date === today) {
      try {
        heightNow = predictor.getWaterLevelAtTime({ time: now }).level;
      } catch {
        heightNow = null;
      }
    }
    collection[resourceId(station.name, date)] = {
      type: "Feature",
      geometry,
      properties: {
        name: station.name,
        source: sourceId,
        datum: forecast.datum ?? "CD",
        units: "m",
        date,
        extremes,
        ...(predictor.modelled ? { heights: heightsOf(predictor, date) } : {}),
        heightNow,
        coefficient: date === today ? predictor.getCoefficientAtTime({ time: now }) : null,
        timestamp: now.toISOString(),
      },
    };
  }
  return collection;
}
