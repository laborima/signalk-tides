/**
 * Completes tide tables with a Slackwater station. The tables give the official
 * times and heights of the turns; the station gives the shape of the tide in
 * between, which is far from a cosine in places such as the French Atlantic
 * coast, and stands in where the tables have a gap or have run out.
 */
import type { TableExtreme } from "./types.js";
import { tableExtreme } from "./table.js";

const HOUR_MS = 3600_000;
/**
 * A computed turn and a table turn of the same kind closer than this are the
 * same turn. At neaps the two can be over two hours apart, on a flat high water,
 * while two highs are about twelve hours apart.
 */
const SAME_TURN_MS = 3 * HOUR_MS;

/** What is needed of a Slackwater station predictor. */
export interface TideModel {
  getExtremesPrediction(options: { start: Date; end: Date }): { extremes: { time: Date; level: number; high: boolean }[] };
  getWaterLevelAtTime(options: { time: Date }): { level: number };
}

const levelAt = (model: TideModel, time: Date) => model.getWaterLevelAtTime({ time }).level;

/**
 * Mean height of the tables above the model, or null without a table. The two
 * use different zeros, and the tables follow the mean sea level of their year,
 * so it is measured rather than fixed.
 */
export function meanOffset(table: TableExtreme[], model: TideModel): number | null {
  if (table.length === 0) return null;
  return table.reduce((sum, { time, level }) => sum + level - levelAt(model, time), 0) / table.length;
}

/** The turns of the tables, plus the computed ones where the tables have none. */
export function completeExtremes(
  table: TableExtreme[],
  model: TideModel,
  offset: number,
  { start, end }: { start: Date; end: Date },
): TableExtreme[] {
  const missing = model
    .getExtremesPrediction({ start, end })
    .extremes.filter(
      ({ time, high }) =>
        !table.some((e) => e.high === high && Math.abs(e.time.getTime() - time.getTime()) < SAME_TURN_MS),
    )
    .map(({ time, level, high }) => tableExtreme(high, time, Math.round((level + offset) * 100) / 100, null));
  return [...table, ...missing].sort((a, b) => a.time.getTime() - b.time.getTime());
}

/**
 * Height at an instant: the model, moved so that it goes through the height of
 * each turn. The correction slides from one turn to the next.
 */
export function createBlendedHeight(extremes: TableExtreme[], model: TideModel): (time: Date) => number {
  const anchors = extremes.map(({ time, level }) => ({
    at: time.getTime(),
    correction: level - levelAt(model, time),
  }));

  function correctionAt(t: number): number {
    const next = anchors.findIndex(({ at }) => at >= t);
    if (next === -1) return anchors.at(-1)?.correction ?? 0;
    if (next === 0) return anchors[0].correction;
    const [a, b] = [anchors[next - 1], anchors[next]];
    return a.correction + ((b.correction - a.correction) * (t - a.at)) / (b.at - a.at);
  }

  return (time) => Math.round((levelAt(model, time) + correctionAt(time.getTime())) * 1000) / 1000;
}
