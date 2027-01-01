const $ = id => document.getElementById(id);
let visited = new Set();
try { visited = new Set(JSON.parse(localStorage.getItem("atlante-visited") || "[]")); } catch(e) { visited = new Set(); }
let draft = new Set(visited), mapSvg = null, mapPaths = [], visibleCountryCodes = [];
let flagMode = localStorage.getItem("atlante-map-mode") === "flags";
let mapView = localStorage.getItem("atlante-view") === "flat" ? "flat" : "globe";
let globeInstance = null;
let globePolygons = [];
let globeBaseMaterial = null;
let globeBaseTextureConstructor = null;
let globeHoverCode = "";
let globeLastMouseEvent = null;
let globeHoverHideTimer = null;
const globeFlagMaterials = new Map();
const globeColorMaterials = new Map();
const globeLoadingFlags = new Set();
const mapPatternUrls = new Map();
const mapPatternLoading = new Set();

function ensureCompactGlobeTooltipStyle(){
  if(document.getElementById("compact-globe-tooltip-style")) return;
  const style=document.createElement("style");
  style.id="compact-globe-tooltip-style";
  style.textContent=".float-tooltip-kap{width:max-content!important;max-width:none!important;height:auto!important;padding:3px 5px!important;font-size:12px!important;line-height:1!important;background:#263349!important;border-radius:5px!important}.float-tooltip-kap>div{width:max-content!important;height:auto!important}.float-tooltip-kap *{box-sizing:border-box}";
  document.head.append(style);
}
ensureCompactGlobeTooltipStyle();

const SPECIAL_FLAG_FILES = {
  XK: "Flag of Kosovo.svg",
  UN: "Flag of the United Nations.svg",
  ABK: "Flag of Abkhazia.svg",
  OST: "Flag of South Ossetia.svg",
  SOL: "Flag of Somaliland.svg",
  TRN: "Flag of Transnistria (state).svg",
  NCY: "Flag of the Turkish Republic of Northern Cyprus.svg"
};
const GLOBE_DATA = window.ATLANTE_GLOBE_DATA || {};
const GLOBE_VARINT_ALPHABET="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function decodeGlobeCountries(data){
  if(!data||!Array.isArray(data.f)) return null;
  const scale=data.q||1000;
  const features=data.f.map(item=>{
    const polygons=item.g.map(polygon=>polygon.map(entry=>{
      const fine=typeof entry==="string"?1:entry[0];
      const encoded=typeof entry==="string"?entry:entry[1];
      const unit=scale*fine;
      const ring=[];
      let x=0,y=0,pos=0,axis=0;
      while(pos<encoded.length){
        let value=0,shift=0,code;
        do{
          code=GLOBE_VARINT_ALPHABET.indexOf(encoded[pos++]);
          value|=(code&31)<<shift;
          shift+=5;
        }while(code&32);
        const delta=(value&1)?-((value+1)>>1):(value>>1);
        if(axis===0){x+=delta;axis=1;}
        else{y+=delta;axis=0;ring.push([x/unit,y/unit]);}
      }
      return ring;
    }));
    const p=item.p;
    return {type:"Feature",properties:{ISO_A2_EH:p.c,NAME:p.n,NAME_EN:p.n,NAME_IT:p.i||p.n,LABEL_X:p.x,LABEL_Y:p.y,ISLANDS:item.s||null},geometry:{type:"MultiPolygon",coordinates:polygons}};
  });
  return {type:"FeatureCollection",features};
}
const embeddedFlag = name => (GLOBE_DATA.flags && GLOBE_DATA.flags[name]) || `./assets/flags/${name}.png`;
const LOCAL_SPECIAL_FLAGS = {
  XK: embeddedFlag("xk"),
  XK2: embeddedFlag("kos"),
  ABK: embeddedFlag("abk"),
  OST: embeddedFlag("ost"),
  SOL: embeddedFlag("sol"),
  TRN: embeddedFlag("trn"),
  NCY: embeddedFlag("ncy")
};
const INTERNAL_FLAG_ALIASES = {
  AKR: "GB",
  ASH: "AU",
  BAY: "KZ",
  CLI: "FR",
  CSI: "AU",
  DHE: "GB",
  IOT: "AU",
  GTM: "US",
  SIC: "IN",
  SPR: "UN",
  NCY: "NCY",
  SOL: "SOL"
};
const WIKIMEDIA_FILE_URL = "https://commons.wikimedia.org/wiki/Special:FilePath/";
const CONTINENTS = ["Africa","America Settentrionale","America Meridionale","Asia","Europa","Oceania","Antartide"];
const MAP_COMPONENT_GAP = 12;
const COUNTRY_BORDER_PAIRS = `AD-ES AD-FR AE-OM AE-SA AF-CN AF-IR AF-PK AF-TJ AF-TM AF-UZ AL-GR AL-ME AL-MK AM-AZ AM-GE AM-IR AM-TR AO-CD AO-CG AO-NA AO-ZM AR-BO AR-BR AR-CL AR-PY AR-UY AT-CH AT-CZ AT-DE AT-HU AT-IT AT-LI
AT-SI AT-SK AZ-GE AZ-IR AZ-RU AZ-TR BA-HR BA-ME BA-RS BD-IN BD-MM BE-DE BE-FR BE-LU BE-NL BF-BJ BF-CI BF-GH BF-ML BF-NE BF-TG BG-GR BG-MK BG-RO BG-RS BG-TR BI-CD BI-RW BI-TZ BJ-NE BJ-NG BJ-TG
BN-MY BO-BR BO-CL BO-PE BO-PY BR-CO BR-FR BR-GY BR-PE BR-PY BR-SR BR-UY BR-VE BT-CN BT-IN BW-NA BW-ZA BW-ZW BY-LT BY-LV BY-PL BY-RU BY-UA BZ-GT BZ-MX CA-US CD-CF CD-CG CD-RW CD-SS CD-TZ CD-UG
CD-ZM CF-CG CF-CM CF-SD CF-SS CF-TD CG-CM CG-GA CH-DE CH-FR CH-IT CH-LI CI-GH CI-GN CI-LR CI-ML CL-PE CM-GA CM-GQ CM-NG CM-TD CN-HK CN-IN CN-KG CN-KP CN-KZ CN-LA CN-MM CN-MN CN-NP CN-PK CN-RU
CN-TJ CN-VN CO-EC CO-PA CO-PE CO-VE CR-NI CR-PA CZ-DE CZ-PL CZ-SK DE-DK DE-FR DE-LU DE-NL DE-PL DJ-ER DJ-ET DO-HT DZ-EH DZ-LY DZ-MA DZ-ML DZ-MR DZ-NE DZ-TN EC-PE EE-LV EE-RU EG-IL EG-LY EG-PS
EG-SD EH-MA EH-MR ER-ET ER-SD ES-FR ES-GI ES-MA ES-PT ET-KE ET-SD ET-SO ET-SS FI-NO FI-RU FI-SE FR-IT FR-LU FR-MC FR-SR GA-GQ GB-IE GE-RU GE-TR GH-TG GM-SN GN-GW GN-LR GN-ML GN-SL GN-SN GR-MK
GR-TR GT-HN GT-MX GT-SV GW-SN GY-SR GY-VE HN-NI HN-SV HR-HU HR-ME HR-RS HR-SI HU-RO HU-RS HU-SI HU-SK HU-UA ID-MY ID-PG ID-TL IL-JO IL-LB IL-PS IL-SY IN-MM IN-NP IN-PK IQ-IR IQ-JO IQ-KW IQ-SA
IQ-SY IQ-TR IR-PK IR-TM IR-TR IT-SI IT-SM IT-VA JO-PS JO-SA JO-SY KE-SO KE-SS KE-TZ KE-UG KG-KZ KG-TJ KG-UZ KH-LA KH-TH KH-VN KP-KR KP-RU KW-SA KZ-RU KZ-TM KZ-UZ LA-MM LA-TH LA-VN LB-SY LR-SL
LS-ZA LT-LV LT-PL LT-RU LV-RU LY-NE LY-SD LY-TD LY-TN MD-RO MD-UA ME-RS MF-SX MK-RS ML-MR ML-NE ML-SN MM-TH MN-RU MR-SN MW-MZ MW-TZ MW-ZM MX-US MY-TH MZ-SZ MZ-TZ MZ-ZA MZ-ZM MZ-ZW NA-ZA NA-ZM
NE-NG NE-TD NG-TD NO-RU NO-SE OM-SA OM-YE PL-RU PL-SK PL-UA QA-SA RO-RS RO-UA RU-UA RW-TZ RW-UG SA-YE SD-SS SD-TD SK-UA SS-UG SY-TR SZ-ZA TJ-UZ TM-UZ TZ-UG TZ-ZM ZA-ZW ZM-ZW XK-AL XK-ME XK-MK XK-RS TW-CN`.split(/\s+/).map(pair=>pair.split("-"));
const MAP_COLOR_PALETTE = Array.from({length:18},(_,index)=>{
  const hue=index*20;
  return [[hue,82,48],[hue,74,60],[hue,88,40]];
}).flat();
const MAP_FIXED_COUNTRY_COLORS = new Map([
  ["CN",[0,82,52]],["CA",[0,82,52]],["RU",[220,82,48]],["AQ",[195,75,66]]
]);
let mapCountryColors = new Map();
const NORTH_AMERICA_CODES = new Set("AG AI BS BB BZ BM CA KY CR CU DM DO SV GL GD GP GT HT HN JM MQ MX MS AW CW SX NI PA PR BL KN LC MF PM VC TT TC US VG VI".split(" "));
const SOUTH_AMERICA_CODES = new Set("AR BO BR CL CO EC FK GF GY PY PE SR UY VE".split(" "));

let serviceWorkerReady;
function notifyFlagCache(action,url) {
  if(!window.isSecureContext||!("serviceWorker" in navigator)) return;
  if(!serviceWorkerReady) serviceWorkerReady=navigator.serviceWorker.ready;
  serviceWorkerReady.then(registration=>{
    if(registration.active) registration.active.postMessage({action,url});
  }).catch(error=>console.warn("Impossibile aggiornare la cache offline della bandiera.",error));
}

const validCountryCodes=new Set(COUNTRIES.map(country=>country.code));
visited=new Set([...visited].filter(code=>validCountryCodes.has(code)));
draft=new Set(visited);
COUNTRIES.forEach(country=>{
  if(NORTH_AMERICA_CODES.has(country.code)) country.continent="America Settentrionale";
  else if(SOUTH_AMERICA_CODES.has(country.code)) country.continent="America Meridionale";
  else if(country.continent==="America") country.continent="America Settentrionale";
  else if(country.code==="RU") country.continent="Europa";
  else if(["CY","TR","NCY"].includes(country.code)) country.continent="Asia";
  else if(country.continent==="Europa/Asia") country.continent="Europa";
});
function specialFlagUrl(code) {
  const file= SPECIAL_FLAG_FILES[code];
  return file ? WIKIMEDIA_FILE_URL+encodeURIComponent(file)+"?width=320" : "";
}
function mapFlagUrls(code) {
  const localAlias=LOCAL_SPECIAL_FLAGS[code];
  if (INTERNAL_FLAG_ALIASES[code]) code = INTERNAL_FLAG_ALIASES[code];
  if (code==="NCY"||code==="SOL"||code==="ABK"||code==="OST"||code==="TRN"||code==="XK") {
    const local=localAlias||LOCAL_SPECIAL_FLAGS[code];
    return [local,specialFlagUrl(code), ...(code==="XK"?["https://flagcdn.com/w320/xk.png"]:[])].filter(Boolean);
  }
  if (code==="XK") return [LOCAL_SPECIAL_FLAGS.XK,specialFlagUrl(code), "https://flagcdn.com/w320/xk.png"].filter(Boolean);
  if (specialFlagUrl(code)) {
    const urls=[specialFlagUrl(code)];
    if (/^[A-Z]{2}$/.test(code)) urls.push(`https://flagcdn.com/w320/${code.toLowerCase()}.png`);
    return urls;
  }
  if (/^[A-Z]{2}$/.test(code)) return [
    `https://flagcdn.com/w320/${code.toLowerCase()}.png`,
    `https://cdn.jsdelivr.net/npm/country-flag-icons@3.5.0/3x2/${code}.svg`
  ];
  return [];
}
function normalizeMapCode(code, d) {
  if (code !== "-99") return code;
  const coordinates = d.match(/-?\d+(?:\.\d+)?/g);
  if (!coordinates) return code;
  let xSum = 0;
  let ySum = 0;
  let xCount = 0;
  let yCount = 0;
  let maxY = -Infinity;
  for (let i = 0; i < coordinates.length - 1; i += 2) {
    const x = Number(coordinates[i]);
    const actualY = Number(coordinates[i + 1]);
    if (!Number.isFinite(x) || !Number.isFinite(actualY)) continue;
    xSum += x;
    xCount++;
    ySum += actualY;
    yCount++;
    maxY = Math.max(maxY, actualY);
  }
  const averageX = xCount ? xSum / xCount : 0;
  const averageY = yCount ? ySum / yCount : 0;
  if (averageY > 430 || maxY > 470) return "AQ";
  if (averageX < 160 && averageY > 40 && averageY < 180) return "US";
  if (averageX > 580 && averageY < 130) return "RU";
  return code;
}
function mapPathComponents(d) {
  const rings = [];
  let start = -1;
  for (let index = 0; index < d.length; index++) {
    if (d[index] !== "M") continue;
    if (start >= 0) rings.push(d.slice(start, index));
    start = index;
  }
  if (start < 0) return [{d,bounds:null}];
  rings.push(d.slice(start));

  const shapes = rings.map(ring => {
    const values = (ring.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    const points = [];
    for (let index = 0; index + 1 < values.length; index += 2) {
      points.push({x: values[index], y: values[index + 1]});
    }
    if (points.length < 3) return null;
    let area = 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    points.forEach((point, index) => {
      const next = points[(index + 1) % points.length];
      area += point.x * next.y - next.x * point.y;
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    });
    area = Math.abs(area) / 2;
    return area ? {ring, points, area, bounds: {minX,minY,maxX,maxY}, parent: -1} : null;
  });
  const validShapes = shapes.filter(Boolean);
  if (!validShapes.length) return [{d,bounds:null}];

  validShapes.forEach((shape, index) => {
    const point = shape.points[0];
    let parentArea = Infinity;
    validShapes.forEach((candidate, candidateIndex) => {
      if (candidateIndex === index || candidate.area <= shape.area || candidate.area >= parentArea) return;
      if (point.x < candidate.bounds.minX || point.x > candidate.bounds.maxX ||
          point.y < candidate.bounds.minY || point.y > candidate.bounds.maxY) return;
      let inside = false;
      for (let i = 0, j = candidate.points.length - 1; i < candidate.points.length; j = i++) {
        const a = candidate.points[i];
        const b = candidate.points[j];
        if ((a.y > point.y) !== (b.y > point.y) &&
            point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
      }
      if (inside) {
        shape.parent = candidateIndex;
        parentArea = candidate.area;
      }
    });
  });

  const depth = index => {
    let result = 0;
    let parent = validShapes[index].parent;
    while (parent >= 0) {
      result++;
      parent = validShapes[parent].parent;
    }
    return result;
  };
  const components = [];
  validShapes.forEach((shape, index) => {
    if (depth(index) % 2 !== 0) return;
    const component = [shape.ring];
    validShapes.forEach(candidate => {
      if (candidate.parent === index) component.push(candidate.ring);
    });
    components.push({d:component.join(""),bounds:shape.bounds});
  });
  return components.length ? components : [{d,bounds:null}];
}
function groupMapComponents(components) {
  const parents=components.map((_,index)=>index);
  const find=index=>parents[index]===index?index:(parents[index]=find(parents[index]));
  const join=(first,second)=>{
    first=find(first);
    second=find(second);
    if(first!==second) parents[second]=first;
  };
  const distance=(first,second)=>{
    if(!first.bounds||!second.bounds) return Infinity;
    const gapX=Math.max(0,first.bounds.minX-second.bounds.maxX,second.bounds.minX-first.bounds.maxX);
    const gapY=Math.max(0,first.bounds.minY-second.bounds.maxY,second.bounds.minY-first.bounds.maxY);
    return Math.hypot(gapX,gapY);
  };
  components.forEach((component,index)=>{
    for(let other=index+1;other<components.length;other++){
      if(distance(component,components[other])<=MAP_COMPONENT_GAP) join(index,other);
    }
  });
  const groups=new Map();
  components.forEach((component,index)=>{
    const root=find(index);
    let group=groups.get(root);
    if(!group){
      group={components:[],bounds:component.bounds?{...component.bounds}:null};
      groups.set(root,group);
    }
    group.components.push(component);
    if(component.bounds){
      group.bounds=group.bounds||{...component.bounds};
      group.bounds.minX=Math.min(group.bounds.minX,component.bounds.minX);
      group.bounds.minY=Math.min(group.bounds.minY,component.bounds.minY);
      group.bounds.maxX=Math.max(group.bounds.maxX,component.bounds.maxX);
      group.bounds.maxY=Math.max(group.bounds.maxY,component.bounds.maxY);
    }
  });
  return [...groups.values()];
}
function mapFill(code, patternId) {
  if (!visited.has(code)) return "#b8bdc2";
  if (flagMode && mapPatternUrls.has(code)) return `url(#${patternId})`;
  return countryColor(code);
}
function updateMapPatterns() {
  if (!mapSvg) return;
  let defs = mapSvg.querySelector("defs");
  if (!defs) {
    defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    mapSvg.insertBefore(defs, mapSvg.firstChild);
  }
  defs.replaceChildren();
  if (!flagMode) {
    mapPaths.forEach(({path,code})=>path.setAttribute("fill",mapFill(code)));
    return;
  }
  mapPatternUrls.clear();
  const codes=[...new Set(mapPaths.filter(({code})=>visited.has(code)).map(({code})=>code))];
  codes.forEach(code=>{
    const urls = mapFlagUrls(code);
    if (!urls.length || mapPatternLoading.has(code)) return;
    mapPatternLoading.add(code);
    (async()=>{
      let dataUrl = "";
      for (const url of urls) {
        try {
          const response = await fetch(url, {mode:"cors",cache:"force-cache"});
          if (!response.ok) continue;
          const blob = await response.blob();
          dataUrl = await new Promise(resolve=>{
            const reader = new FileReader();
            reader.onload = ()=>resolve(String(reader.result));
            reader.onerror = ()=>resolve("");
            reader.readAsDataURL(blob);
          });
          if (dataUrl) {
            notifyFlagCache("CACHE_FLAG_IMAGE",url);
            break;
          }
        } catch(error) {}
      }
      mapPatternLoading.delete(code);
      if (!dataUrl || !mapSvg || !flagMode) return;
      mapPatternUrls.set(code, dataUrl);
      applyCountryPatterns(code);
    })();
  });
}
function applyCountryPatterns(code) {
  if (!mapSvg || !flagMode) return;
  const dataUrl = mapPatternUrls.get(code);
  if (!dataUrl) return;
  const defs = mapSvg.querySelector("defs");
  if (!defs) return;
  const patterns=new Map();
  mapPaths.filter(({code:pathCode})=>pathCode===code).forEach(({patternId,patternBounds})=>{
    if(patternBounds) patterns.set(patternId,patternBounds);
  });
  patterns.forEach((bounds,patternId)=>{
    const width=bounds.maxX-bounds.minX;
    const height=bounds.maxY-bounds.minY;
    if(width<=0||height<=0) return;
    const pattern = document.createElementNS("http://www.w3.org/2000/svg", "pattern");
    pattern.setAttribute("id", patternId);
    pattern.setAttribute("patternUnits", "userSpaceOnUse");
    pattern.setAttribute("patternContentUnits", "userSpaceOnUse");
    pattern.setAttribute("x", String(bounds.minX));
    pattern.setAttribute("y", String(bounds.minY));
    pattern.setAttribute("width", String(width));
    pattern.setAttribute("height", String(height));
    const image = document.createElementNS("http://www.w3.org/2000/svg", "image");
    image.setAttribute("href", dataUrl);
    image.setAttribute("x", "0");
    image.setAttribute("y", "0");
    image.setAttribute("width", String(width));
    image.setAttribute("height", String(height));
    image.setAttribute("preserveAspectRatio", "none");
    pattern.append(image);
    defs.append(pattern);
  });
  mapPaths.filter(({code:pathCode})=>pathCode===code).forEach(({path,patternId})=>{
    path.setAttribute("fill", `url(#${patternId})`);
  });
}
const FLAG_GLOBE_ICON = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect x='9' y='6' width='4' height='54' rx='2' fill='#cfd8e6'/><path d='M13 9C24 4 32 14 43 9S52 6 59 9V43C52 40 48 48 43 43S24 38 13 43Z' fill='#fff'/><circle cx='36' cy='26' r='11' fill='#2f8de4' stroke='#1b5fa8' stroke-width='1.4'/><ellipse cx='36' cy='26' rx='5.0' ry='11' fill='none' stroke='#ffffffcc' stroke-width='1.3'/><path d='M25 26H47M27.0 20.5Q36 23.8 45.0 20.5M27.0 31.5Q36 34.8 45.0 31.5' fill='none' stroke='#ffffffcc' stroke-width='1.3' stroke-linecap='round'/></svg>";
function updateMapStyleControl() {
  const button = $("mapStyleToggle");
  if (!button) return;
  button.setAttribute("aria-pressed", String(flagMode));
  if(flagMode) $("mapStyleIcon").innerHTML = FLAG_GLOBE_ICON;
  else $("mapStyleIcon").textContent = "🎨";
  $("mapStyleLabel").textContent = flagMode ? "Bandiere" : "Colori";
  button.setAttribute("aria-label", flagMode ? "Passa alla modalità colori" : "Passa alla modalità bandiere");
}
function createFlag(code) {
  const img = document.createElement("img");
  img.className = "flag";
  img.alt = "";
  img.loading = "lazy";
  const sources = mapFlagUrls(code).map(url=>url.replace("w320","w80"));
  if (/^[A-Z]{2}$/.test(code)&&code==="XK") sources.unshift(LOCAL_SPECIAL_FLAGS.XK);
  if (!sources.length) img.style.display = "none";
  let sourceIndex = 0;
  let currentSource = "";
  const tryNextSource = () => {
    if (sourceIndex >= sources.length) {
      img.style.display = "none";
      return;
    }
    currentSource = sources[sourceIndex++];
    img.src = currentSource;
  };
  img.addEventListener("load",()=>notifyFlagCache("CACHE_FLAG_IMAGE",currentSource),{once:true});
  img.addEventListener("error",()=>{
    notifyFlagCache("REMOVE_FLAG_IMAGE",currentSource);
    tryNextSource();
  });
  tryNextSource();
  return img;
}
function normalizeSearch(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("it");
}
function render() {
  $("count").textContent = visited.size;
  $("percent").textContent = Math.round(visited.size / COUNTRIES.length * 100) + "%";
  $("continents").textContent = new Set(COUNTRIES.filter(c => visited.has(c.code)).map(c => c.continent)).size;
  const host = $("visited"); host.replaceChildren();
  const items = COUNTRIES.filter(c => visited.has(c.code));
  if (!items.length) { const p=document.createElement("div"); p.className="empty"; p.textContent="I Paesi che aggiungerai compariranno qui."; host.append(p); }
  CONTINENTS.forEach(continent=>{
    const countries=items.filter(c=>c.continent===continent).sort((a,b)=>a.name.localeCompare(b.name,"it"));
    if(!countries.length) return;
    const section=document.createElement("section");
    section.className="visited-continent";
    const heading=document.createElement("h3");
    const continentTotal=COUNTRIES.filter(c=>c.continent===continent).length;
    heading.append(continent+" ");
    const continentCount=document.createElement("span");
    continentCount.className="continent-count";
    continentCount.textContent=`(${countries.length}/${continentTotal})`;
    heading.append(continentCount);
    const list=document.createElement("div");
    list.className="visited-group";
    countries.forEach(c=>{
      const chip=document.createElement("div");
      chip.className="country-chip";
      chip.append(createFlag(c.code));
      const name=document.createElement("span");
      name.textContent=c.name;
      chip.append(name);
      list.append(chip);
    });
    section.append(heading,list);
    host.append(section);
  });
  mapPaths.forEach(({path,code,patternId})=>{
    path.setAttribute("fill",mapFill(code,patternId));
  });
  updateMapPatterns();
  mapPaths.forEach(({path,code,patternId})=>{
    path.setAttribute("fill",mapFill(code,patternId));
  });
  updateMapStyleControl();
  updateGlobePolygons();
}
function renderContinentFilters(){
  const host=$("continentFilters");
  if(!host) return;
  host.replaceChildren();
  ["Tutti",...CONTINENTS].forEach(continent=>{
    const button=document.createElement("button");
    button.type="button";
    button.className="continent-button";
    button.textContent=continent;
    button.addEventListener("click",()=>{
      $("search").value=continent==="Tutti"?"":continent;
      renderList();
    });
    host.append(button);
  });
}
function drawMap(features){
  mapSvg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  mapSvg.setAttribute("viewBox","0 0 1000 500");
  mapSvg.setAttribute("role","img");
  mapSvg.setAttribute("aria-label","Mappa del mondo dei Paesi visitati");
  mapSvg.classList.add("world-map");
  const countriesGroup=document.createElementNS("http://www.w3.org/2000/svg","g");
  mapPaths=[];
  const mapFeatures=features.map(feature=>({...feature, mapCode:normalizeMapCode(feature.code,feature.d)}));
  assignMapCountryColors(mapFeatures.map(feature=>feature.mapCode));
  mapFeatures.forEach((feature,index)=>{
    const d=feature.d;
    const code=feature.mapCode;
    groupMapComponents(mapPathComponents(d)).forEach((group,groupIndex)=>{
      const patternId=`flag-pattern-${code}-${index}-${groupIndex}`;
      group.components.forEach(component=>{
        const path=document.createElementNS("http://www.w3.org/2000/svg","path");
        path.setAttribute("d",component.d);
        path.setAttribute("fill",mapFill(code,patternId));
        path.setAttribute("stroke","#f1f2f3");
        path.setAttribute("stroke-width","0.55");
        path.setAttribute("vector-effect","non-scaling-stroke");
        path.setAttribute("data-country-code",code);
        path.dataset.patternId=patternId;
        path.addEventListener("click",event=>{
          event.stopPropagation();
          showMapTooltip(event,code);
        });
        countriesGroup.append(path);
        if(code) mapPaths.push({path,code,patternId,patternBounds:group.bounds});
      });
    });
  });
  mapSvg.append(countriesGroup);
  $("map2d").replaceChildren(mapSvg);
  $("map2d").addEventListener("click",event=>{
    if(event.target===mapSvg) hideMapTooltip();
  },{once:false});
  updateMapPatterns();
  mapPaths.forEach(({path,code,patternId})=>{
    path.setAttribute("fill",mapFill(code,patternId));
  });
  updateMapStyleControl();
}
// Nome dell'isola cliccata (se il poligono sotto il punto e' un'isola nota), altrimenti "".
function globeIslandName(feature,coords){
  const islands=feature&&feature.properties&&feature.properties.ISLANDS;
  const polygons=feature&&feature.geometry&&feature.geometry.coordinates;
  if(!islands||!polygons||!coords||!isFinite(coords.lat)||!isFinite(coords.lng)) return "";
  if(!feature.__islandBoxes){
    feature.__islandBoxes=polygons.map(polygon=>{
      const ring=polygon[0];
      let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
      for(const point of ring){
        if(point[0]<west) west=point[0];
        if(point[0]>east) east=point[0];
        if(point[1]<south) south=point[1];
        if(point[1]>north) north=point[1];
      }
      return {west,south,east,north};
    });
  }
  const x=coords.lng,y=coords.lat,boxes=feature.__islandBoxes;
  let containing=-1;
  for(let index=0;index<polygons.length&&containing<0;index++){
    const box=boxes[index];
    if(x<box.west||x>box.east||y<box.south||y>box.north) continue;
    const ring=polygons[index][0];
    let inside=false;
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){
      const a=ring[i],b=ring[j];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
    }
    if(inside) containing=index;
  }
  if(containing>=0) return islands[containing]||"";
  // Click vicinissimo al bordo: prende l'isola nominata piu' vicina entro ~0,1 gradi.
  let best="",bestDistance=0.1;
  for(const key of Object.keys(islands)){
    const box=boxes[+key];
    const dx=Math.max(box.west-x,0,x-box.east),dy=Math.max(box.south-y,0,y-box.north);
    const distance=Math.hypot(dx,dy);
    if(distance<bestDistance){bestDistance=distance;best=islands[key];}
  }
  return best;
}
function countryName(code){
  if(code==="XK") return "Kosovo";
  return (COUNTRIES.find(country=>country.code===code)||{}).name||code;
}
function tooltipFlagUrl(code){
  const urls=mapFlagUrls(code);
  return urls&&urls[0]||specialFlagUrl(code)||"";
}
function sameAsCountryName(islandName,code){
  const clean=text=>String(text||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/^(isola|isole|arcipelago)\s+(di\s+|del\s+|della\s+|dei\s+|delle\s+)?/,"").replace(/[^a-z0-9]+/g," ").trim();
  return clean(islandName)===clean(countryName(code));
}
function showMapTooltip(event,code,islandName){
  const tooltip=$("mapTooltip");
  if(!tooltip) return;
  tooltip.replaceChildren();
  const name=document.createElement("span");
  name.textContent=islandName&&!sameAsCountryName(islandName,code)?`${islandName} (${countryName(code)})`:countryName(code);
  const flag=document.createElement("img");
  flag.alt="";
  const url=tooltipFlagUrl(code);
  if(url) flag.src=url;
  else flag.style.display="none";
  tooltip.append(name,flag);
  tooltip.hidden=false;
  moveMapTooltip(event);
}
function moveMapTooltip(event){
  const tooltip=$("mapTooltip");
  const host=$("map");
  if(!tooltip||!host||tooltip.hidden) return;
  const hostRect=host.getBoundingClientRect();
  const left=Math.min(hostRect.width-tooltip.offsetWidth-8,Math.max(8,event.clientX-hostRect.left+12));
  const top=Math.min(hostRect.height-tooltip.offsetHeight-8,Math.max(8,event.clientY-hostRect.top+12));
  tooltip.style.left=`${left}px`;
  tooltip.style.top=`${top}px`;
}
function hideMapTooltip(){
  const tooltip=$("mapTooltip");
  if(tooltip) tooltip.hidden=true;
}
function updateCustomGlobeHover(feature){
  if(globeHoverHideTimer){
    clearTimeout(globeHoverHideTimer);
    globeHoverHideTimer=null;
  }
  globeHoverCode=feature?globeCountryCode(feature):"";
  if(!globeHoverCode){
    globeHoverHideTimer=setTimeout(()=>{
      if(!globeHoverCode) hideMapTooltip();
    },80);
    return;
  }
  if(globeLastMouseEvent) showMapTooltip(globeLastMouseEvent,globeHoverCode);
}
function setupCustomGlobeTooltip(){
  if(!globeInstance||$("map3d").dataset.customTooltip==="true") return;
  $("map3d").dataset.customTooltip="true";
  globeInstance.onPolygonHover(()=>{});
  $("map3d").addEventListener("mousemove",event=>{globeLastMouseEvent=event;});
  globeInstance.controls().addEventListener("start",hideMapTooltip);
  document.addEventListener("pointerdown",event=>{
    const in3d=$("map3d").classList.contains("active")&&$("map3d").contains(event.target);
    const in2d=$("map2d").classList.contains("active")&&$("map2d").contains(event.target);
    if(!in3d&&!in2d) hideMapTooltip();
  });
  globeInstance.onPolygonClick((feature,event,coords)=>{
    if(!feature){hideMapTooltip();return;}
    const microCode=globeMicroStateAt(coords);
    if(microCode){showMapTooltip(event||globeLastMouseEvent,microCode);return;}
    const code=globeCountryCode(feature);
    if(!code) return;
    showMapTooltip(event||globeLastMouseEvent,code,globeIslandName(feature,coords));
  });
}
/* ===== Marcatori per gli Stati piccoli + ricerca sul globo ===== */
const GLOBE_MARKER_MAX_KM2=4000;
let globeRingTimer=null,globeTooltipTimer=null,globeCountryInfoCache=new Map(),globeSearchIndex=null;
function globeNormalize(text){return String(text||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 ]+/g," ").replace(/\s+/g," ").trim();}
function globeAngularDistance(lat1,lng1,lat2,lng2){
  const rad=Math.PI/180,dLat=(lat2-lat1)*rad,dLng=(lng2-lng1)*rad;
  const h=Math.sin(dLat/2)**2+Math.cos(lat1*rad)*Math.cos(lat2*rad)*Math.sin(dLng/2)**2;
  return 2*Math.asin(Math.min(1,Math.sqrt(h)))/rad;
}
function globeCountryInfo(code){
  if(globeCountryInfoCache.has(code)) return globeCountryInfoCache.get(code);
  const feature=globePolygons.find(item=>globeCountryCode(item)===code);
  if(!feature||!feature.geometry){globeCountryInfoCache.set(code,null);return null;}
  const centre=globeFeatureCentroid(feature);
  const polygons=[];
  let total=0;
  for(const polygon of feature.geometry.coordinates){
    const ring=polygon[0];
    let minLat=90,maxLat=-90,minLng=1e9,maxLng=-1e9,sum=0;
    for(let i=0;i<ring.length;i++){
      const [x,y]=ring[i],[nx,ny]=ring[(i+1)%ring.length];
      if(x<minLng)minLng=x;if(x>maxLng)maxLng=x;if(y<minLat)minLat=y;if(y>maxLat)maxLat=y;
      sum+=x*ny-nx*y;
    }
    const midLat=(minLat+maxLat)/2;
    const area=Math.abs(sum/2)*111*111*Math.cos(midLat*Math.PI/180);
    total+=area;
    polygons.push({area,midLat,midLng:(minLng+maxLng)/2,height:maxLat-minLat,width:(maxLng-minLng)*Math.cos(midLat*Math.PI/180)});
  }
  let span=1;
  for(const polygon of polygons){
    if(total>=GLOBE_MARKER_MAX_KM2&&polygon.area<total*0.05) continue;
    const reach=globeAngularDistance(centre.lat,centre.lng,polygon.midLat,polygon.midLng);
    span=Math.max(span,2*reach+Math.max(polygon.height,polygon.width));
  }
  const info={lat:centre.lat,lng:centre.lng,area:total,span:Math.min(span,110)};
  globeCountryInfoCache.set(code,info);
  return info;
}
let globeMicroList=null;
function globePointInRing(ring,lng,lat){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];
    if((yi>lat)!==(yj>lat)&&lng<(xj-xi)*(lat-yi)/(yj-yi)+xi) inside=!inside;
  }
  return inside;
}
// Gli Stati minuscoli (Vaticano, San Marino, Monaco...) stanno dentro o accanto a un paese piu grande:
// il click sul globo cade spesso sul vicino, quindi controlliamo noi in quale poligono piccolo cade il punto.
function globeMicroStateAt(coords){
  if(!coords||!Number.isFinite(coords.lat)||!Number.isFinite(coords.lng)) return "";
  if(!globeMicroList){
    globeMicroList=[];
    const seen=new Set();
    for(const feature of globePolygons){
      const code=globeCountryCode(feature);
      if(!code||seen.has(code)) continue;
      seen.add(code);
      const info=globeCountryInfo(code);
      if(!info||info.area>=GLOBE_MARKER_MAX_KM2) continue;
      const polygons=feature.geometry.coordinates.map(polygon=>{
        const ring=polygon[0];
        let minLng=1e9,maxLng=-1e9,minLat=90,maxLat=-90;
        for(const [x,y] of ring){if(x<minLng)minLng=x;if(x>maxLng)maxLng=x;if(y<minLat)minLat=y;if(y>maxLat)maxLat=y;}
        return {ring,minLng,maxLng,minLat,maxLat};
      });
      globeMicroList.push({code,polygons});
    }
  }
  const offsets=[[0,0],[0.002,0],[-0.002,0],[0,0.002],[0,-0.002]];
  // area di tocco minima di circa 4 pixel, per gli Stati cosi piccoli da non poterli centrare con il dito
  const hostHeight=Math.max(200,($("map")||{}).clientHeight||400);
  const tolerance=Math.max(0.002,4*Math.max(0.01,getGlobeAltitude())/(0.0187*hostHeight));
  const cosLat=Math.max(0.2,Math.cos(coords.lat*Math.PI/180));
  for(const item of globeMicroList){
    for(const polygon of item.polygons){
      const size=Math.max(polygon.maxLng-polygon.minLng,polygon.maxLat-polygon.minLat);
      if(size<tolerance*2){
        const dx=(coords.lng-(polygon.minLng+polygon.maxLng)/2)*cosLat,dy=coords.lat-(polygon.minLat+polygon.maxLat)/2;
        if(Math.hypot(dx,dy)<=tolerance) return item.code;
        continue;
      }
      if(coords.lng<polygon.minLng-0.003||coords.lng>polygon.maxLng+0.003||coords.lat<polygon.minLat-0.003||coords.lat>polygon.maxLat+0.003) continue;
      for(const [dx,dy] of offsets){
        if(globePointInRing(polygon.ring,coords.lng+dx,coords.lat+dy)) return item.code;
      }
    }
  }
  return "";
}
function globeSearchEntries(){
  if(globeSearchIndex) return globeSearchIndex;
  const english=new Map();
  for(const feature of globePolygons){
    const code=globeCountryCode(feature);
    if(code&&!english.has(code)) english.set(code,(feature.properties&&feature.properties.NAME_EN)||"");
  }
  globeSearchIndex=COUNTRIES.map(country=>({code:country.code,name:countryName(country.code),keys:[globeNormalize(countryName(country.code)),globeNormalize(english.get(country.code)),globeNormalize(country.code)].filter(Boolean)}));
  return globeSearchIndex;
}
function searchGlobeCountries(query){
  const q=globeNormalize(query);
  if(!q) return [];
  const results=[];
  for(const entry of globeSearchEntries()){
    let score=-1;
    entry.keys.forEach((key,index)=>{
      if(index===2){if(key===q) score=Math.max(score,2);return;}
      if(key.startsWith(q)) score=Math.max(score,4);
      else if(key.includes(" "+q)) score=Math.max(score,3);
      else if(q.length>=3&&key.includes(q)) score=Math.max(score,1);
    });
    if(score>=0) results.push({entry,score});
  }
  results.sort((x,y)=>y.score-x.score||x.entry.name.localeCompare(y.entry.name,"it"));
  return results.slice(0,8).map(item=>item.entry);
}
function focusGlobeCountry(code){
  if(!globeInstance) return;
  const info=globeCountryInfo(code);
  if(!info) return;
  if(mapView!=="globe") setMapView("globe");
  hideMapTooltip();
  clearTimeout(globeRingTimer);clearTimeout(globeTooltipTimer);
  const altitude=info.area<5?0.022:info.area<400?0.04:Math.min(1.7,Math.max(0.12,info.span/40+0.1));
  globeInstance.controls().autoRotate=false;
  globeInstance.pointOfView({lat:info.lat,lng:info.lng,altitude},1300);
  const radius=Math.min(10,Math.max(1,info.span*0.4+0.5));
  globeInstance
    .ringsData([{lat:info.lat,lng:info.lng}])
    .ringAltitude(0.026)
    .ringColor(()=>t=>`rgba(255,214,102,${(1-t)*0.95})`)
    .ringMaxRadius(radius)
    .ringPropagationSpeed(radius/1.4)
    .ringRepeatPeriod(900);
  globeTooltipTimer=setTimeout(()=>{
    const rect=$("map").getBoundingClientRect();
    showMapTooltip({clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2},code);
  },1400);
  globeRingTimer=setTimeout(()=>{if(globeInstance) globeInstance.ringsData([]);},5200);
}
function setupGlobeSearch(){
  const input=$("globeSearchInput"),list=$("globeSearchResults"),clear=$("globeSearchClear");
  if(!input||!list||input.dataset.ready==="true") return;
  input.dataset.ready="true";
  let current=[];
  const close=()=>{list.hidden=true;list.replaceChildren();current=[];};
  const choose=entry=>{
    close();
    input.value=entry.name;
    clear.hidden=false;
    input.blur();
    focusGlobeCountry(entry.code);
  };
  const render=()=>{
    clear.hidden=!input.value;
    current=searchGlobeCountries(input.value);
    list.replaceChildren();
    if(!input.value.trim()){list.hidden=true;return;}
    if(!current.length){
      const empty=document.createElement("li");
      empty.className="empty";empty.textContent="Nessun risultato";
      list.append(empty);list.hidden=false;return;
    }
    current.forEach(entry=>{
      const item=document.createElement("li");
      item.setAttribute("role","option");
      const flag=document.createElement("img");
      flag.alt="";flag.loading="lazy";
      const url=tooltipFlagUrl(entry.code);
      if(url) flag.src=url;else flag.style.visibility="hidden";
      const name=document.createElement("span");
      name.textContent=entry.name;
      item.append(flag,name);
      item.addEventListener("pointerdown",event=>{event.preventDefault();choose(entry);});
      list.append(item);
    });
    list.hidden=false;
  };
  input.addEventListener("input",render);
  input.addEventListener("focus",render);
  input.addEventListener("keydown",event=>{
    if(event.key==="Enter"&&current[0]){event.preventDefault();choose(current[0]);}
    if(event.key==="Escape"){close();input.blur();}
  });
  input.addEventListener("blur",()=>setTimeout(close,120));
  clear.addEventListener("click",()=>{
    input.value="";close();clear.hidden=true;
    if(globeInstance) globeInstance.ringsData([]);
    hideMapTooltip();
  });
}
function countryColor(code){
  const color=mapCountryColors.get(code);
  if(color) return color;
  let hash=0;
  for(let i=0;i<code.length;i++) hash=(hash*31+code.charCodeAt(i))|0;
  const hue=(Math.abs(hash)*137.508)%360;
  return `hsl(${hue}, 72%, 52%)`;
}
function assignMapCountryColors(codes){
  const adjacency=new Map([...new Set(codes)].map(code=>[code,new Set()]));
  COUNTRY_BORDER_PAIRS.forEach(([first,second])=>{
    if(!adjacency.has(first)||!adjacency.has(second)) return;
    adjacency.get(first).add(second);
    adjacency.get(second).add(first);
  });
  const assigned=new Map([...MAP_FIXED_COUNTRY_COLORS].filter(([code])=>adjacency.has(code)));
  const remaining=new Set([...adjacency.keys()].filter(code=>!assigned.has(code)));
  while(remaining.size){
    let selectedCode="";
    let selectedSaturation=-1;
    let selectedDegree=-1;
    remaining.forEach(code=>{
      const neighborColors=new Set([...adjacency.get(code)].map(neighbor=>assigned.get(neighbor)).filter(Boolean).map(color=>color.join(",")));
      const unassignedDegree=[...adjacency.get(code)].filter(neighbor=>remaining.has(neighbor)).length;
      if(neighborColors.size>selectedSaturation||
          (neighborColors.size===selectedSaturation&&unassignedDegree>selectedDegree)||
          (neighborColors.size===selectedSaturation&&unassignedDegree===selectedDegree&&code<selectedCode)){
        selectedCode=code;
        selectedSaturation=neighborColors.size;
        selectedDegree=unassignedDegree;
      }
    });
    const neighborColors=[...adjacency.get(selectedCode)].map(neighbor=>assigned.get(neighbor)).filter(Boolean);
    let selectedColor=null;
    let bestDistance=-1;
    MAP_COLOR_PALETTE.forEach(color=>{
      const distance=neighborColors.length
        ?Math.min(...neighborColors.map(neighborColor=>mapColorDistance(color,neighborColor)))
        :Infinity;
      if(distance>bestDistance){
        selectedColor=color;
        bestDistance=distance;
      }
    });
    assigned.set(selectedCode,selectedColor);
    remaining.delete(selectedCode);
  }
  mapCountryColors=new Map([...assigned].map(([code,[hue,saturation,lightness]])=>{
    return [code,`hsl(${hue}, ${saturation}%, ${lightness}%)`];
  }));
}
function mapColorDistance(first,second){
  const hueDifference=Math.abs(first[0]-second[0]);
  const hueDistance=Math.min(hueDifference,360-hueDifference);
  const saturationDistance=Math.abs(first[1]-second[1]);
  const lightnessDistance=Math.abs(first[2]-second[2]);
  return Math.sqrt((hueDistance*0.65)**2+(saturationDistance*0.5)**2+(lightnessDistance*2)**2);
}
function save(){try{localStorage.setItem("atlante-visited",JSON.stringify([...visited]));}catch(e){}render();}
function openSheet(){ $("sheet").classList.remove("hidden"); draft=new Set(visited); $("search").value=""; renderList(); setTimeout(()=>$("search").focus(),80); }
function closeSheet(){ $("sheet").classList.add("hidden"); }
function renderList(){
  const q=normalizeSearch($("search").value.trim());
  const continentHost=$("continentFilters");
  if(continentHost){
    [...continentHost.children].forEach(button=>{
      const selected=button.textContent==="Tutti" ? q==="" : normalizeSearch(button.textContent)===q;
      button.classList.toggle("active",selected);
    });
  }
  const arr=COUNTRIES.filter(c=>{
    const name=normalizeSearch(c.name);
    const continent=normalizeSearch(c.continent);
    return name.includes(q)||continent.includes(q);
  }).sort((a,b)=>a.name.localeCompare(b.name,"it"));
  visibleCountryCodes=arr.map(c=>c.code);
  const host=$("countryList");host.replaceChildren();
  arr.forEach(c=>{
    const row=document.createElement("label");row.className="country-row";
    const f=createFlag(c.code);
    const n=document.createElement("span");n.className="name";n.textContent=c.name;
    const co=document.createElement("span");co.className="continent";co.textContent=c.continent;
    const cb=document.createElement("input");cb.type="checkbox";cb.checked=draft.has(c.code);
    cb.addEventListener("change",()=>{cb.checked?draft.add(c.code):draft.delete(c.code);updateSelectionControls();});
    row.append(f,n,co,cb);host.append(row);
  });
  updateSelectionControls();
}
function updateSelectionControls(){
  $("selectionCount").textContent=draft.size+" selezionati";
  const selectAll=$("selectAllCheckbox");
  if(selectAll){
    const selectedVisible=visibleCountryCodes.filter(code=>draft.has(code)).length;
    selectAll.checked=visibleCountryCodes.length>0&&selectedVisible===visibleCountryCodes.length;
    selectAll.indeterminate=selectedVisible>0&&selectedVisible<visibleCountryCodes.length;
  }
}
$("addBtn").addEventListener("click",openSheet);
$("mapStyleToggle").addEventListener("click",()=>{
  flagMode=!flagMode;
  try{localStorage.setItem("atlante-map-mode",flagMode?"flags":"colors");}catch(e){}
  render();
});
$("closeBtn").addEventListener("click",closeSheet);$("cancelBtn").addEventListener("click",closeSheet);$("scrim").addEventListener("click",closeSheet);
$("search").addEventListener("input",renderList);
$("selectAllCheckbox").addEventListener("change",e=>{
  visibleCountryCodes.forEach(code=>e.target.checked?draft.add(code):draft.delete(code));
  renderList();
});
$("clearBtn").addEventListener("click",()=>{draft.clear();renderList();});
$("confirmBtn").addEventListener("click",()=>{visited=new Set(draft);save();closeSheet();});
$("exportBtn").addEventListener("click",()=>{
  const blob=new Blob([JSON.stringify({visited:[...visited],version:2},null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="backup-terrae.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$("importBtn").addEventListener("click",()=>$("fileInput").click());
$("fileInput").addEventListener("change",async e=>{
  const file=e.target.files[0];if(!file)return;
  try{const data=JSON.parse(await file.text());if(!Array.isArray(data.visited))throw Error("Formato non valido");visited=new Set(data.visited.filter(code=>COUNTRIES.some(c=>c.code===code)));save();alert("Backup importato!");}
  catch(err){alert("File di backup non valido.");}e.target.value="";
});

function showMapError(message){const s=$("mapStatus");if(s){s.textContent=message;s.style.display="block";}}
const GREENLAND_MAP_D="M386.5,69.2L380.3,83.1L366,81.1L350.1,63.7L361.3,61.9L350.8,62.4L360.7,61.3L348.2,53.7L356.5,50.8L297.1,32.9L389.6,21.1L373.9,19L468.4,23.7L442.1,26.2L456.2,26.6L436.8,36.9L447.3,43.1L423,46.8L440.3,54L418.8,54.3L438.4,55.4Z";
function globeCountryCode(feature){
  const properties=feature.properties||{};
  const naturalEarthName=(properties.NAME||properties.ADMIN||properties.name||"").toString().toLowerCase();
  if(naturalEarthName.includes("somaliland")) return "SOL";
  const code=properties.ISO_A2_EH||properties.ISO_A2||properties.iso_a2||properties.ISO_A2||properties.ADM0_A3;
  const raw=code&&code!==-99&&code!=="-99" ? String(code).toUpperCase() : "";
  if(raw==="KOS") return "XK";
  if(raw==="GRL") return "GL";
  if(raw==="-99"&&naturalEarthName.includes("kosovo")) return "XK";
  return raw;
}
function globeFeatureCentroid(feature){
  const properties=feature.properties||{};
  const labelLat=Number(properties.LABEL_Y??properties.LABELY??properties.label_y);
  const labelLng=Number(properties.LABEL_X??properties.LABELX??properties.label_x);
  if(Number.isFinite(labelLat)&&Number.isFinite(labelLng)) return {lat:labelLat,lng:labelLng};
  const coordinates=[];
  const collect=value=>{
    if(!Array.isArray(value)) return;
    if(typeof value[0]==="number"&&typeof value[1]==="number"){coordinates.push([value[0],value[1]]);return;}
    value.forEach(collect);
  };
  collect(feature.geometry&&feature.geometry.coordinates);
  if(!coordinates.length) return null;
  let lng=0,lat=0;
  coordinates.forEach(([x,y])=>{lng+=x;lat+=y;});
  return {lat:lat/coordinates.length,lng:lng/coordinates.length};
}
function loadGlobeFlag(code){
  if(globeFlagMaterials.has(code)||globeLoadingFlags.has(code)||!globeBaseMaterial||!globeBaseTextureConstructor) return;
  const urls=mapFlagUrls(code);
  if(!urls.length) return;
  globeLoadingFlags.add(code);
  const image=new Image();
  image.crossOrigin="anonymous";
  let sourceIndex=0;
  const trySource=()=>{
    if(sourceIndex>=urls.length){globeLoadingFlags.delete(code);return;}
    image.onerror=trySource;
    image.onload=()=>{
      const canvas=document.createElement("canvas");
      canvas.width=512;
      canvas.height=320;
      const context=canvas.getContext("2d");
      context.drawImage(image,0,0,canvas.width,canvas.height);
      const texture=new globeBaseTextureConstructor(canvas);
      texture.anisotropy=8;
      texture.needsUpdate=true;
      const material=globeBaseMaterial.clone();
      material.map=texture;
      material.needsUpdate=true;
      globeFlagMaterials.set(code,material);
      globeLoadingFlags.delete(code);
      if(globeInstance){
        updateGlobePolygons();
        globeInstance.polygonsData(globePolygons);
        setTimeout(updateGlobePolygons,50);
      }
    };
    image.src=urls[sourceIndex++];
  };
  trySource();
}
let globeFlagsSignature=null;
function updateGlobeFlags(force){
  if(!globeInstance||typeof globeInstance.htmlElementsData!=="function") return;
  const shouldShow=!flagMode&&getGlobeAltitude()<0.55;
  const signature=shouldShow?[...visited].sort().join(","):"";
  if(!force&&signature===globeFlagsSignature) return;
  globeFlagsSignature=signature;
  const flags=shouldShow?globePolygons.filter(feature=>visited.has(globeCountryCode(feature))).map(feature=>{
    const centroid=globeFeatureCentroid(feature);
    return centroid?{code:globeCountryCode(feature),name:(feature.properties||{}).NAME_IT||(feature.properties||{}).NAME_EN||(feature.properties||{}).NAME||"",...centroid}:null;
  }).filter(Boolean):[];
  globeInstance
    .htmlElementsData(flags)
    .htmlLat("lat")
    .htmlLng("lng")
    .htmlAltitude(0.022)
    .htmlElement(data=>{
      const image=document.createElement("img");
      image.className="globe-country-flag";
      image.alt=data.name?`Bandiera di ${data.name}`:"";
      image.title=data.name;
      const sources=mapFlagUrls(data.code);
      if(sources.length) image.src=sources[0];
      return image;
    });
}
function getGlobeAltitude(){
  if(!globeInstance||typeof globeInstance.camera!=="function") return Infinity;
  const radius=100;
  const distance=globeInstance.camera().position.length();
  return Math.max(0,distance/radius-1);
}
let globeFlagVisibilityFrame=null;
function scheduleGlobeFlagVisibilityUpdate(){
  if(globeFlagVisibilityFrame) cancelAnimationFrame(globeFlagVisibilityFrame);
  globeFlagVisibilityFrame=requestAnimationFrame(()=>{
    globeFlagVisibilityFrame=null;
    updateGlobeFlags();
  });
}
function updateGlobePolygons(){
  if((!globeBaseMaterial||!globeBaseTextureConstructor)&&globeInstance){
    globeInstance.scene().traverse(object=>{
      if(!object.material) return;
      const materials=Array.isArray(object.material)?object.material:[object.material];
      if(!globeBaseTextureConstructor){
        const textured=materials.find(material=>material.map&&typeof material.clone==="function");
        if(textured) globeBaseTextureConstructor=textured.map.constructor;
      }
      if(!globeBaseMaterial&&object.isMesh){
        const cloneable=materials.find(material=>!material.map&&typeof material.clone==="function");
        if(cloneable) globeBaseMaterial=cloneable;
      }
    });
  }
  if(!globeInstance||!globePolygons.length) return;
  globeColorMaterials.clear();
  if(flagMode){
    if(typeof globeInstance.polygonCapMaterial==="function"&&globeBaseMaterial){
      globeInstance.polygonCapMaterial(feature=>{
        const code=globeCountryCode(feature);
        if(!visited.has(code)){
          const unvisitedMaterial=globeBaseMaterial.clone();
          unvisitedMaterial.map=null;
          unvisitedMaterial.color&&unvisitedMaterial.color.setHex(0x465870);
          if(unvisitedMaterial.emissive){
            unvisitedMaterial.emissive.setHex(0x465870);
            unvisitedMaterial.emissiveIntensity=0.18;
          }
          unvisitedMaterial.transparent=false;
          unvisitedMaterial.opacity=1;
          unvisitedMaterial.needsUpdate=true;
          return unvisitedMaterial;
        }
        loadGlobeFlag(code);
        if(globeFlagMaterials.has(code)) return globeFlagMaterials.get(code);
        const placeholder=globeBaseMaterial.clone();
        placeholder.map=null;
        placeholder.color&&placeholder.color.setHex(0x53d6a0);
        if(placeholder.emissive){placeholder.emissive.setHex(0x53d6a0);placeholder.emissiveIntensity=0.12;}
        placeholder.transparent=true;
        placeholder.opacity=0.35;
        return placeholder;
      });
    }
  }else{
    if(typeof globeInstance.polygonCapMaterial==="function"){
      globeInstance.polygonCapMaterial(null);
    }
  }
  globeInstance
    .polygonsTransitionDuration(300)
    .polygonAltitude(feature=>{
      const code=globeCountryCode(feature);
      return visited.has(code)?0.018:0.006;
    })
    .polygonSideColor(feature=>visited.has(globeCountryCode(feature))?"#287d60":null);
  if(!flagMode){
    globeInstance.polygonCapColor(feature=>{
      const code=globeCountryCode(feature);
      if(!visited.has(code)) return "rgb(70,88,112)";
      return countryColor(code);
    });
  }
  updateGlobeFlags(true);
  globeCullGroups=null;
  updateGlobeCulling();
}
let globeCullGroups=null;
function collectGlobeCullGroups(){
  const groups=[];
  globeInstance.scene().traverse(object=>{
    if(object.__globeObjType!=="polygon") return;
    const mesh=object.children&&object.children[0];
    if(!mesh||!mesh.geometry||!mesh.geometry.attributes||!mesh.geometry.attributes.position) return;
    if(!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const sphere=mesh.geometry.boundingSphere;
    if(!sphere||!isFinite(sphere.radius)) return;
    const length=sphere.center.length();
    if(!length) return;
    groups.push({object,x:sphere.center.x/length,y:sphere.center.y/length,z:sphere.center.z/length,theta:Math.asin(Math.min(1,sphere.radius*1.03/length))});
  });
  return groups;
}
function updateGlobeCulling(){
  if(!globeInstance||typeof globeInstance.camera!=="function") return;
  if(!globeCullGroups||globeCullGroups.length<globePolygons.length) globeCullGroups=collectGlobeCullGroups();
  const position=globeInstance.camera().position;
  const distance=position.length();
  if(!distance||distance<=100) return;
  const horizon=Math.acos(Math.min(1,100/distance))+0.08;
  const cx=position.x/distance,cy=position.y/distance,cz=position.z/distance;
  for(const group of globeCullGroups){
    const dot=group.x*cx+group.y*cy+group.z*cz;
    group.object.visible=Math.acos(Math.max(-1,Math.min(1,dot)))-group.theta<horizon;
  }
}
function setupAdaptiveGlobeResolution(){
  const renderer=globeInstance&&typeof globeInstance.renderer==="function"?globeInstance.renderer():null;
  if(!renderer||typeof renderer.setPixelRatio!=="function") return;
  const fullRatio=renderer.getPixelRatio();
  const movingRatio=Math.min(fullRatio,1.5);
  if(movingRatio>=fullRatio) return;
  let moving=false,timer=null;
  globeInstance.controls().addEventListener("change",()=>{
    if(!moving){moving=true;renderer.setPixelRatio(movingRatio);}
    clearTimeout(timer);
    timer=setTimeout(()=>{moving=false;renderer.setPixelRatio(fullRatio);},220);
  });
}
function retryGlobeMaterials(){
  const delays=flagMode?[0,150,500,1200,3000,5000]:[0,1200];
  delays.forEach(delay=>setTimeout(()=>{
    if(!globeInstance||!globePolygons.length) return;
    updateGlobePolygons();
  },delay));
}
async function initGlobe(){
  if(typeof Globe!=="function"){
    showMapError("Globo 3D non disponibile: controlla la connessione.");
    return;
  }
  try{
    globeInstance=Globe()($("map3d"))
      .backgroundColor("#07111f")
      .globeImageUrl(GLOBE_DATA.earth)
      .bumpImageUrl(GLOBE_DATA.bump)
      .atmosphereColor("#67a7d9")
      .atmosphereAltitude(0.16)
      .polygonStrokeColor(()=>"#d7e2ef");
    window.atlanteGlobe=globeInstance;
    window.atlanteGlobeDebug=()=>{
      return {baseTexture:!!globeBaseTextureConstructor,baseMaterial:!!globeBaseMaterial,flags:globeFlagMaterials.size,loading:[...globeLoadingFlags]};
    };
    globeInstance.controls().autoRotate=false;
    globeInstance.controls().minDistance=101.9;
    globeInstance.controls().addEventListener("change",scheduleGlobeFlagVisibilityUpdate);
    globeInstance.controls().addEventListener("change",updateGlobeCulling);
    setupAdaptiveGlobeResolution();
    globeInstance.pointOfView({lat:20,lng:12,altitude:1.95});
    const resizeGlobe=()=>{
      const host=$("map");
      if(!host||!globeInstance) return;
      const width=Math.max(1,Math.round(host.clientWidth));
      const height=Math.max(1,Math.round(host.clientHeight));
      globeInstance.width(width).height(height);
      const sceneContainer=$("map3d").querySelector(".scene-container");
      if(sceneContainer){
        sceneContainer.style.setProperty("width",`${width}px`,`important`);
        sceneContainer.style.setProperty("height",`${height}px`,`important`);
      }
      const canvas=$("map3d").querySelector("canvas");
      if(canvas){
        canvas.style.setProperty("width",`${width}px`,`important`);
        canvas.style.setProperty("height",`${height}px`,`important`);
      }
    };
    resizeGlobe();
    if(window.ResizeObserver){
      const globeResizeObserver=new ResizeObserver(resizeGlobe);
      globeResizeObserver.observe($("map"));
    }else{
      window.addEventListener("resize",resizeGlobe);
    }
    globeInstance.scene().traverse(object=>{
      if(!object.material) return;
      const materials=Array.isArray(object.material)?object.material:[object.material];
      if(!globeBaseTextureConstructor){
        const textured=materials.find(material=>material.map&&typeof material.clone==="function");
        if(textured) globeBaseTextureConstructor=textured.map.constructor;
      }
      if(!globeBaseMaterial&&object.isMesh){
        const cloneable=materials.find(material=>!material.map&&typeof material.clone==="function");
        if(cloneable) globeBaseMaterial=cloneable;
      }
    });
    globePolygons=(decodeGlobeCountries(window.ATLANTE_GLOBE_COUNTRIES)||await (await fetch("./assets/countries10m.geojson")).json()).features;
    globeInstance
      .polygonsData(globePolygons)
      .polygonStrokeColor(()=>"#b9c7d7");
    setupCustomGlobeTooltip();
    setupGlobeSearch();
    updateGlobePolygons();
    updateGlobeFlags();
    retryGlobeMaterials();
    requestAnimationFrame(resizeGlobe);
    setTimeout(resizeGlobe,300);
    const status=$("mapStatus"); if(status) status.style.display="none";
  }catch(error){
    console.error(error);
    showMapError("Impossibile caricare il globo 3D.");
  }
}
function setMapView(view){
  mapView=view==="flat"?"flat":"globe";
  try{localStorage.setItem("atlante-view",mapView);}catch(e){}
  $("map3d").classList.toggle("active",mapView==="globe");
  $("map2d").classList.toggle("active",mapView==="flat");
  $("globeViewBtn").classList.toggle("active",mapView==="globe");
  $("flatViewBtn").classList.toggle("active",mapView==="flat");
  $("mapStyleToggle").style.display="flex";
  const globeSearchBox=$("globeSearch");
  if(globeSearchBox) globeSearchBox.hidden=mapView!=="globe";
  if(mapView==="globe"&&globeInstance){
    globeInstance.controls().update();
    updateGlobePolygons();
    requestAnimationFrame(()=>requestAnimationFrame(updateGlobePolygons));
  }
}
function initMap(){
  if(!Array.isArray(window.ATLANTE_MAP_PATHS)){
    showMapError("Mappa non disponibile: ricarica l’applicazione.");
    return;
  }
  if(!window.ATLANTE_MAP_PATHS.some(feature=>feature.code==="GL")){
    window.ATLANTE_MAP_PATHS.push({code:"GL",d:GREENLAND_MAP_D});
  }
  drawMap(window.ATLANTE_MAP_PATHS);
  initGlobe();
  setMapView(mapView);
  if(mapView==="flat"){const status=$("mapStatus");if(status)status.style.display="none";}
}
$("globeViewBtn").addEventListener("click",()=>setMapView("globe"));
$("flatViewBtn").addEventListener("click",()=>setMapView("flat"));
if (Array.isArray(COUNTRIES)) {
  renderContinentFilters();renderList();render();initMap();
} else {
  showMapError("Errore nel caricamento dell'elenco Paesi.");
}
if("serviceWorker" in navigator){
  window.addEventListener("load",()=>{
    navigator.serviceWorker.register("./sw.js").catch(error=>console.error("Impossibile registrare il service worker per l’uso offline.",error));
  });
}