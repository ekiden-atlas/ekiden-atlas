# Course geometry tooling (Hakone / Izumo / All-Japan)

Offline helpers used to rebuild `data/ekiden-course-{hak,izu,zen}.json`. They are not part of the site build or CI.
Requires Python 3 with `numpy` and `Pillow`. Network use is limited to public endpoints:

* **Stations** (`stations.json`): coordinates come from the organizers' published 所在地 / 地点 (hakone-ekiden.jp, daigaku-ekiden.com, izumo-ekiden.jp), geocoded with the 国土地理院 address search (`msearch.gsi.go.jp`) and cross-checked against OpenStreetMap features. Each entry keeps its source string; it is copied into the `stations` field of each course file.
* **Route** (`densify4.py`): OpenStreetMap road geometry through the public OSRM router, chained through anchor points on the course roads named in the organizers' route notices. Results that use expressways or detour (>1.15x of the previous segment) are re-split; `extra-anchors.json` holds the hand-placed anchors (Hakone 3区 湘南新道, 2区 第一京浜 head, All-Japan 7区 県道鳥羽松阪線 tail). The 復路 legs of Hakone are the reverse of the 往路 legs (official course notice).
* **Elevation** (`dem.py`): 国土地理院 標高タイル DEM5A (`dem5a_png`, z15), falling back to DEM5B/5C and DEM10B (`dem_png`, z14), bilinear sampling every 25 m, median + mean smoothing. It is terrain height: bridges and tunnels are not modelled.
* `assemble.py` rebuilds the course JSON (path, 100 m elevation profile, gain/loss/max, Street View points kept within 30 m of the path, `approximate` flag when the route length differs from the official leg distance by more than 3%).
* `names.py` lists the road names along a route (OSRM match), used to reject expressway use.

Usage (writes intermediates to `$COURSE_OUT`, default `/tmp/ekiden-course-out`):

    python3 densify4.py hak          # route legs -> $COURSE_OUT/dense4-hak.json
    SRC=dense4 python3 assemble.py hak   # -> $COURSE_OUT/out-hak.json, review, then copy to data/

Official leg distances are never changed; `routeKm` is the length of our polyline and is compared with it.
