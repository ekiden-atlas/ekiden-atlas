// One key and one display spelling per athlete, across every page (results, athlete pages,
// rankings, ekiden line-ups and the time machine). Stored rows are never rewritten.
import {ATHLETE_NAME_ALIASES} from '../data/athlete-name-aliases.js';
import {OFFICIAL_CLUB_ROSTER} from '../data/official-club-roster.js';

export const nameSearch=name=>String(name??'').normalize('NFC').replace(/\s/g,'').toLowerCase();

const canonicalByKey=new Map();
const keyByKey=new Map();
for(const [canonical,...variants] of ATHLETE_NAME_ALIASES){
 const key=nameSearch(canonical);
 for(const spelling of [canonical,...variants]){
   canonicalByKey.set(nameSearch(spelling),canonical);
   keyByKey.set(nameSearch(spelling),key);
 }
}
// Same athlete = same key. nameSearch already ignores spaces; the alias table adds the
// reviewed kanji variants (廣/広, 髙/高, 凜/凛, 栁/柳, 邊/邉, 﨑/崎, ニ/二).
export function athleteKey(name){
 const key=nameSearch(name);
 return keyByKey.get(key)??key;
}
export const sameAthlete=(a,b)=>athleteKey(a)===athleteKey(b);
// The reviewed canonical spelling, or '' when the name has no known variant.
export const aliasCanonicalName=name=>canonicalByKey.get(nameSearch(name))??'';

const officialByKey=new Map(OFFICIAL_CLUB_ROSTER.map(row=>[athleteKey(row.name),row.name]));
// Display spelling: official club roster first, then the reviewed canonical spelling, else as recorded.
export function canonicalAthleteName(name){
 return officialByKey.get(athleteKey(name))||aliasCanonicalName(name)||name;
}
