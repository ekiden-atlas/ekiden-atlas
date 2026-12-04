# Ekiden course pages — integration notes (prototype; NOT merged/deployed)

Files (mirror repo paths):
- `js/ekiden-course.js` — ESM module: `renderEkidenCourse(el,{id,t,base,lang})`, `destroyEkidenCourse()`, `loadLeaflet()`. Leaflet 1.9.4 (JS+CSS) is injected from jsDelivr only when the route renders.
- `data/ekiden-course-{hak,izu,zen}.json` — legs (official km, route path, 200 m elevation profile, Waseda results, records for Hakone only), sources, caveats.
- `css/ekiden-course.append.css` — append to `style.css` (all classes `ec-*`).
- `i18n/ekiden-course.i18n.js` — keys `ec*` for zh (primary), zh-Hant and ja (both marked `_review:true`). Merge into `js/i18n.js` / `js/i18n-zh-hant.js`.

## app.js changes
1. Route (in the hash router, before the fallback):
```js
let ekidenCourse=null; // module cache
const m=hash.match(/^#ekiden\/(hak|izu|zen)$/);
if(m){
  ekidenCourse??=await import('./ekiden-course.js');
  await ekidenCourse.renderEkidenCourse(app,{id:m[1],t,base:'.',lang:language()});
  setPageMeta({title:`${raceName(m[1])} コース / 路线`,path:`/ekiden/${m[1]}/`}); // use the PR #271 SEO helper
  return;
}
```
2. Cleanup on every route change (top of the render function): `ekidenCourse?.destroyEkidenCourse();` — removes the Leaflet map, timers and all listeners (AbortController). No ScrollTrigger is used.
3. `renderEkidenIntro()`: in each `<li data-ekiden-stage>` add, next to the results button:
   `<a class="btn btn-sm" href="#ekiden/${race}">${E(t('ecOpenCourse'))} →</a>` (add key `ecOpenCourse`: zh「查看路线与海拔」, zh-Hant「查看路線與海拔」, ja「コースと高低差」). The intro is zh-only today, so links appear only in zh unless the intro is enabled for other languages.
4. Real paths: `scripts/build-site.mjs` should emit `/ekiden/{hak,izu,zen}/index.html` shells (same as `/athletes/`) and copy `data/ekiden-course-*.json` to `dist/data/`. Add the three URLs to `sitemap.xml`, with canonical/OG titles per race.
5. CSP/caching: allow `cdn.jsdelivr.net` (script/style) and `tile.openstreetmap.org` (img). Version the JSON with the existing asset-hash scheme.
6. Tests: add the three JSON files to `tests/data-integrity.mjs` (sum of `legs[].km` == 217.1 / 45.1 / 106.8 and equals `EKIDEN_COURSES[id].distances`).

Data rebuild: `/workspace/ekiden-prototypes/course-pages/tools/` (`spec.json` waypoints → `build.mjs` OSRM → `despike.mjs` → `build-data.mjs` elevation + JSON).

## `approximate` flag
Each leg in the JSON has `approximate:true` when the OSM-following route length differs from the official distance by more than 3% (`routeKm` vs `km`). The module shows the `ecApprox` note ("路线为近似") in the leg panel for those legs. Official distances (`km`) are always the authoritative numbers shown. See `route-accuracy.txt`.
