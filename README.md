# signalk-tides

A SignalK plugin that provides offline tidal predictions for the vessel's position, powered by [Slackwater](https://openwaters.io/tides/slackwater/).

Since 2.0, predictions are computed locally from harmonic constituents — no network access or API keys required.

## Installation

Install `signalk-tides` from the SignalK Appstore or manually by running `npm install signalk-tides` in the SignalK server directory (`~/.signalk`).


## Usage

This plugin depends on `navigation.position`. When `environment.depth.belowSurface` is available, it also publishes tide-compensated depth.

It publishes the following [tide data](https://signalk.org/specification/1.7.0/doc/vesselsBranch.html#vesselsregexpenvironmenttide):

* `environment.tide.heightHigh`
* `environment.tide.timeHigh`
* `environment.tide.heightLow`
* `environment.tide.timeLow`
* `environment.tide.heightNow`
* `environment.tide.stationName`
* `environment.tide.stationDistance` — metres from the vessel to the station, when it was chosen by position
* `environment.tide.datum` — the vertical datum the tide heights and `environment.depth.belowChartDatum` are measured from, such as `MLLW`, `LAT` or `CD`. This is the tide station's chart datum. For the rare station without one it is `MSL`, and only the tide heights use it.
* `environment.tide.state` — tide trend, `rising` or `falling`
* `environment.tide.timeToNextExtreme` — seconds until the next high or low water
* `environment.tide.coefficient` — French tidal coefficient of the nearest high water, with the `local` and `shom` sources only

`heightHigh` and `timeHigh` are the next high water, and `heightLow` and `timeLow` the next low water, whichever comes first. When the forecast has none of a kind left (its seven days ran out before the plugin refreshed it), that kind, `state` and `timeToNextExtreme` are `null`.

For each `environment.depth.belowSurface` reading it publishes `environment.depth.belowChartDatum`, the depth below the datum named in `environment.tide.datum`. Charts for an area normally use the same datum as its tide stations, so you can compare this depth with charted soundings. That comparison doesn't hold when the station is far away or in another country's waters. The depth is `null` when the station has no chart datum.

### Tides API

The plugin mounts the [Slackwater API](https://openwaters.io/api/tides/) at `/signalk/v2/api/tides`, which serves station search, extremes, and timeline predictions. The synthetic station `vessel/default` resolves to the configured default station, or the nearest station with tide predictions within 100 km when none is set or the configured one has no predictions. With none in range, the plugin publishes no tide and says so in its status, and the API answers 404:

```
$ curl http://localhost:3000/signalk/v2/api/tides/stations/vessel/default/extremes
```

### Tides resource

It also registers a `tides` resource, which returns the next 7 days of tide extremes for the vessel's position.

```
$ curl http://localhost:3000/signalk/v2/api/resources/tides
```

##### Response

```json
{
   "datum": "MLLW",
   "units": "meters",
   "station": {
      "id": "noaa/9414290",
      "name": "San Francisco",
      "latitude": 37.806,
      "longitude": -122.465
   },
   "extremes": [
      { "time": "2025-03-29T00:45:00.000Z", "level": 0.025, "high": false, "low": true, "label": "Low" },
      { "time": "2025-03-29T07:20:00.000Z", "level": 1.928, "high": true, "low": false, "label": "High" }
   ]
}
```

### Tide table sources

By default (`"source": "slackwater"`) everything above comes from Slackwater. Two other sources read published tide tables instead, and also give the French tidal coefficient:

* `local` reads monthly files named `MM_YYYY.json` from `localTidesPath`, in the SHOM format: `{ "2026-11-09": [["tide.high", "04:05", "5.94m", "84"], ["tide.low", "10:31", "1.43m", "---"]] }`. Times are local to the station, in `localTidesTimezone` or, when it is empty, the timezone of the nearest Slackwater station. `localStationName` overrides the published name, which defaults to the folder name. It works without a position.
* `shom` loads the tables of the SHOM harbor nearest the vessel, with `shomApiKey`.

```json
{ "source": "local", "localTidesPath": "/home/node/.signalk/tides/larochelle", "period": 60 }
```

With these sources:

* the height between two extremes follows a half cosine, the smooth form of the Rule of Twelfths, computed on absolute times so it stays right across midnight;
* the `local` source does better when a Slackwater station is known (`defaultStation`, or the nearest one within 100 km): the height follows the shape predicted by that station, moved to go through each high and low water of the tables. Where the tables have a gap or have run out, the station's own highs and lows stand in, without a coefficient, on the zero of the newest table. The plugin status says when the tables end;
* `environment.tide.coefficient` gives the coefficient of the nearest high water;
* the `tides` resource returns one GeoJSON feature per day, keyed `urn:mrn:signalk:uuid:tides:<station>:<YYYY-MM-DD>`, whose `properties.extremes` are `{ "type": "High", "value": 5.89, "time": "2026-11-09T15:22:00.000Z", "coefficient": 84 }`. With a station, `properties.heights` gives the curve of the day: `{ "start": "2026-11-09T00:00:00.000Z", "step": 900, "values": [4.12, …] }`, `step` in seconds;
* the Tides API routes and the web app still show Slackwater predictions.

For every source, `period` (minutes, default 60) reloads the forecast on a schedule, so an installation without GPS keeps upcoming extremes.

### Chart plotter widget

The plugin offers a tide widget to chart plotters that support Signal K [Plotter Extensions](https://github.com/SignalK/freeboard-sk/blob/master/docs/api/plotter-extensions-api.md), such as [Freeboard-SK](https://github.com/SignalK/freeboard-sk). It shows the tide at the vessel's position: the level now with its trend, and the next high or low water, on the predicted curve. Tapping it opens the full Tides app in a panel beside the chart.

In Freeboard-SK, press and hold an empty spot in a corner of the chart (or right-click it and choose *Add widget here*) and pick *Tides*.

## License

This plugin is a fork of the [signalk-tides-api](https://github.com/joabakk/signalk-tides-api) plugin (which is no longer working) and is licensed under the [Apache License 2.0](LICENSE). Kudos to @joabakk and @sbender9 for the original work. Changes since the fork are © Open Water Software, LLC and contributors.
