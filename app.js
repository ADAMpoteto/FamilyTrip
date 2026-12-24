/* =====================================================================
   データソース（Googleスプレッドシートの公開CSV）
   ・旅の記録 : 旅行日 / 旅行タイトル / 何日目 / 到着時刻 / 出発時刻 / 訪問先名 / メモ（到着時刻は任意）
   ・ヒストリー : 日付 / 内容
   ===================================================================== */
const URL_SHIORI  = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRo5stnTOsjo7t3y-IsCX96ryADJWD0Es6eqRRyYlS99QgWqtLGRMGMCywYysxk47Q-q3nUqW0lea9A/pub?gid=0&single=true&output=csv";
const URL_HISTORY = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRo5stnTOsjo7t3y-IsCX96ryADJWD0Es6eqRRyYlS99QgWqtLGRMGMCywYysxk47Q-q3nUqW0lea9A/pub?gid=566552673&single=true&output=csv";
const URL_CLEANING = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRo5stnTOsjo7t3y-IsCX96ryADJWD0Es6eqRRyYlS99QgWqtLGRMGMCywYysxk47Q-q3nUqW0lea9A/pub?gid=649917247&single=true&output=csv";
const URL_KAJI = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRo5stnTOsjo7t3y-IsCX96ryADJWD0Es6eqRRyYlS99QgWqtLGRMGMCywYysxk47Q-q3nUqW0lea9A/pub?gid=918542610&single=true&output=csv";

/* ---------- ユーティリティ ---------- */
const WD=["日","月","火","水","木","金","土"];
function pd(s){ if(!s) return null; const m=String(s).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/); return m?new Date(+m[1], +m[2]-1, +m[3]):null; }
function addDays(dt,n){ const d=new Date(dt.getTime()); d.setDate(d.getDate()+n); return d; }
function fmtMD(dt){ return `${dt.getMonth()+1}/${dt.getDate()}(${WD[dt.getDay()]})`; }
function daysUntil(dt){ const t=new Date(); t.setHours(0,0,0,0); return Math.round((dt-t)/86400000); }
/* 日付を短く：今年なら 10/27(火)、それ以外は 2025/10/27 */
function shortDate(raw){
  const d=pd(raw); if(!d) return escHtml(raw||"");
  return d.getFullYear()===new Date().getFullYear() ? fmtMD(d) : `${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`;
}
function agoText(raw){
  const d=pd(raw); if(!d) return "";
  const n=-daysUntil(d);
  return n<=0?"今日":n===1?"昨日":`${n}日前`;
}
function mapLink(q){ return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q||"")}`; }
function prefersReduced(){ return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
function escHtml(s){ return String(s==null?"":s).replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
function F(o,k){ return (o && o[k]!=null) ? String(o[k]).trim() : ""; }
function cleanRows(rows){
  return (rows||[]).map(o=>{ const n={}; Object.keys(o).forEach(k=>{ n[k.replace(/^\uFEFF/,"").trim()]=o[k]; }); return n; });
}
function fetchCSV(url){
  return new Promise((resolve,reject)=>{
    if(typeof Papa==="undefined"){ reject(new Error("PapaParse 未読み込み")); return; }
    Papa.parse(url, { download:true, header:true, skipEmptyLines:"greedy", complete:resolve, error:reject });
  });
}
/* ヘッダーなしの行列としてCSVを取得（掃除当番のサマリー表のように結合セルを含む表用） */
function fetchCSVRaw(url){
  return new Promise((resolve,reject)=>{
    if(typeof Papa==="undefined"){ reject(new Error("PapaParse 未読み込み")); return; }
    Papa.parse(url, { download:true, header:false, skipEmptyLines:false, complete:resolve, error:reject });
  });
}
/* 旅行の日数（何日目の最大値）と、今日が旅行中なら何日目か */
function tripSpan(t){ return t.dayList.length ? Math.max(...t.dayList.map(d=>d.day)) : 1; }
function tripTodayDay(t){
  if(!t.dateObj) return 0;
  const du=daysUntil(t.dateObj);
  return (du<=0 && -du<tripSpan(t)) ? (-du+1) : 0;
}
function syncNavHeight(){
  const n=document.querySelector("nav");
  if(n) document.documentElement.style.setProperty("--nav-h", n.offsetHeight+"px");
}
window.addEventListener("resize", syncNavHeight);

/* ---------- ルーティング（戻る/進む・直リンク対応） ---------- */
const NAV_OF={ shiori:"shiori", history:"history", cleaning:"cleaning", kaji:"kaji", keiken:"keiken" };
function applyPage(page){
  document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
  const el=document.getElementById(page); if(!el) return;
  el.classList.add("active");
  const nav=NAV_OF[page]||page;
  document.querySelectorAll(".nav-btn").forEach(b=>b.classList.toggle("active", b.dataset.nav===nav));
  window.scrollTo(0,0);
  if(page==="shiori") drawTripMap();      // 非表示の間は大きさが分からないので、開いたときに描く
}
function goto(page, push){
  if(push===undefined) push=true;
  applyPage(page);
  if(push){ const h="#"+page; if(location.hash!==h) history.pushState({page}, "", h); }
}
function parseHash(){ const h=(location.hash||"").replace(/^#/,""); return {page:h||"shiori"}; }
window.addEventListener("popstate", e=>{ const st=e.state||parseHash(); applyPage(st.page||"shiori"); });
window.addEventListener("scroll", ()=>{ document.querySelector("nav").classList.toggle("scrolled", window.scrollY>4); }, {passive:true});

/* ---------- 旅の記録（あとで見返す用。URL・関数名は shiori のまま） ---------- */
let TRIPS=[], currentDay=0, currentIdx=0;

function buildTrips(rows){
  const map={};
  rows.forEach(o=>{
    const dateRaw=F(o,"旅行日");
    const title=F(o,"旅行タイトル");
    if(!dateRaw && !title) return;            // 空行はスキップ
    const key=dateRaw+"\u0001"+title;
    if(!map[key]) map[key]={ key, dateRaw, title, dateObj:pd(dateRaw), days:{} };
    const dnum=Number(F(o,"何日目"))||1;
    (map[key].days[dnum]=map[key].days[dnum]||[]).push({
      arr:F(o,"到着時刻"), dep:F(o,"出発時刻"), name:F(o,"訪問先名"), note:F(o,"メモ")
    });
  });
  const list=Object.values(map);
  list.forEach(t=>{
    t.dayList=Object.keys(t.days).map(Number).sort((a,b)=>a-b).map(n=>({ day:n, items:t.days[n] }));
    t.stops=t.dayList.reduce((s,d)=>s+d.items.length, 0);
  });
  list.sort((a,b)=>{
    if(!a.dateObj && !b.dateObj) return 0;
    if(!a.dateObj) return 1;
    if(!b.dateObj) return -1;
    return a.dateObj-b.dateObj;
  });
  return list;
}
function pickDefaultTrip(list){
  const t=new Date(); t.setHours(0,0,0,0);
  let idx=list.findIndex(x=>tripTodayDay(x)>0);                 // 旅行中ならそれ
  if(idx<0) idx=list.findIndex(x=>x.dateObj && x.dateObj>=t);   // 次の予定
  if(idx<0){                                                     // 予定がなければいちばん最近に行った旅
    for(let i=list.length-1;i>=0;i--){ if(list[i].dateObj){ idx=i; break; } }
  }
  return idx<0?0:idx;
}
/* 旅の色：出発した季節で決まる（春 / 夏 / 秋 / 冬）。[文字・目印, 地図の塗り] */
const SEASON_COLORS=[["#ff8fb8","#9c2a5a"],["#1fc78c","#0d6b4c"],["#ff9a52","#a04208"],["#6ba5ff","#1d4f9e"]];
function seasonColor(t){
  return t.dateObj ? SEASON_COLORS[Math.floor(((t.dateObj.getMonth()+10)%12)/3)] : ["#c3cbce","#4a5358"];
}

async function loadShiori(){
  const fail=msg=>{ document.getElementById("trip-body").innerHTML=`<div class="loading">${msg}</div>`; document.getElementById("trip-map").hidden=true; };
  let rows;
  try{ const r=await fetchCSV(URL_SHIORI); rows=cleanRows(r.data); }
  catch(e){ fail("読み込みに失敗しました。ネットワーク環境をご確認ください。"); return; }
  TRIPS=buildTrips(rows);
  if(!TRIPS.length){ fail("旅の記録がまだありません"); return; }
  const groups=[];
  TRIPS.forEach((t,i)=>{
    const y=t.dateObj ? `${t.dateObj.getFullYear()}年` : "日付未定";
    if(!groups.length || groups[groups.length-1].y!==y) groups.push({y, opts:[]});
    const md=t.dateObj?`${t.dateObj.getMonth()+1}/${t.dateObj.getDate()} `:"";
    groups[groups.length-1].opts.push(`<option value="${i}">${escHtml(md+(t.title||"（無題の旅）"))}</option>`);
  });
  const sel=document.getElementById("trip-sel");
  sel.innerHTML=groups.map(g=>`<optgroup label="${g.y}">${g.opts.join("")}</optgroup>`).join("");
  sel.onchange=()=>showTrip(Number(sel.value));
  document.getElementById("trip-prev").onclick=()=>showTrip(currentIdx-1);
  document.getElementById("trip-next").onclick=()=>showTrip(currentIdx+1);
  showTrip(pickDefaultTrip(TRIPS));
}

/* "9:30" "09:30" "9時30分" → 分。読めなければ null */
function toMin(v){ const m=kkZen2Han(v).match(/(\d{1,2})\D+(\d{2})/); return m?(+m[1])*60+(+m[2]):null; }
function stayText(arr, dep){
  const a=toMin(arr||""), d=toMin(dep||"");
  if(a==null || d==null || d<=a) return "";
  const n=d-a, h=Math.floor(n/60), m=n%60;
  return (h?`${h}時間`:"")+(m?`${m}分`:"");
}

let openPart=null;      // 開いている時間帯（午前・午後・夜）の番号
function showTrip(i){
  const t=TRIPS[i]; if(!t) return;
  currentIdx=i; openPart=null;
  const td=tripTodayDay(t), di=td ? t.dayList.findIndex(d=>d.day===td) : -1;   // 旅行中ならその日から
  currentDay=Math.max(0, di);
  const [c,fill]=seasonColor(t), root=document.getElementById("shiori");
  root.style.setProperty("--line", c); root.style.setProperty("--area", fill);

  const title=t.title||"（無題の旅）", h=document.getElementById("trip-name");
  h.textContent=title; h.classList.toggle("long", title.length>9);
  document.getElementById("trip-sel").value=String(i);
  const name=j=>TRIPS[j] ? (TRIPS[j].title||"（無題の旅）") : "";
  [["trip-prev",i-1,"前の旅"],["trip-next",i+1,"次の旅"]].forEach(([id,j,l])=>{
    const b=document.getElementById(id); b.disabled=!TRIPS[j]; b.setAttribute("aria-label", TRIPS[j]?`${l}：${name(j)}`:`${l}はありません`);
  });
  document.getElementById("trip-meta").innerHTML=tripMeta(t).map(x=>`<span>${x}</span>`).join("");
  document.getElementById("trip-days").innerHTML=t.dayList.length<2 ? "" : t.dayList.map((d,k)=>
    `<button type="button" data-k="${k}">${d.day}日目${td===d.day?'<i>今日</i>':""}</button>`).join("");
  document.querySelectorAll("#trip-days button").forEach(b=>b.onclick=()=>{ currentDay=Number(b.dataset.k); openPart=null; renderDay(); });
  renderDay();
  prepareTripMap(t);
}
function tripMeta(t){
  const span=tripSpan(t), out=[];
  if(t.dateObj){
    const y=t.dateObj.getFullYear()===new Date().getFullYear() ? "" : `${t.dateObj.getFullYear()}年 `;
    out.push(y+fmtMD(t.dateObj)+(span>1?`〜${fmtMD(addDays(t.dateObj, span-1))}`:""));
  }else out.push(escHtml(t.dateRaw||"日付未定"));
  if(span>1) out.push(`${span-1}泊${span}日`);
  const du=t.dateObj ? daysUntil(t.dateObj) : -1;
  if(du>0) out.push(`<b>あと${du}日</b>`); else if(du===0) out.push("<b>今日出発</b>"); else if(tripTodayDay(t)) out.push("<b>旅行中</b>");
  return out;
}

/* その日の場所を 午前 / 午後 / 夜 に分ける。時刻のない場所は直前の場所と同じ時間帯に入れる */
const PART_NAMES=["午前","午後","夜"];
function dayParts(items){
  let last=null, cur=0;
  const parts=[[],[],[]];
  items.forEach(s=>{
    let m=toMin(s.arr||s.dep||"");
    if(m!=null){
      if(last!=null && m<last-360) m+=1440;      // 日付をまたいだ深夜
      last=m; cur = m<720 ? 0 : m<1080 ? 1 : 2;
    }
    s.part=cur; parts[cur].push(s);
  });
  return parts;
}
function stopHtml(s){
  const time=s.arr||s.dep||"", stay=stayText(s.arr, s.dep);
  const until=(s.arr && s.dep) ? `<small>〜${escHtml(s.dep)}${stay?`（${stay}）`:""}</small>` : "";
  return `<li><time>${escHtml(time)}</time><div>${escHtml(s.name||"（未設定）")}${until}${s.note?`<p>${escHtml(s.note)}</p>`:""}</div></li>`;
}
function renderDay(){
  const t=TRIPS[currentIdx], d=t.dayList[currentDay], box=document.getElementById("trip-body");
  document.querySelectorAll("#trip-days button").forEach((b,k)=>{ b.classList.toggle("on", k===currentDay); b.setAttribute("aria-pressed", k===currentDay); });
  const items=d?d.items:[];
  if(!items.length){ box.innerHTML='<div class="loading">予定がありません</div>'; drawTripMap(); return; }
  const parts=dayParts(items);
  if(items.length===1){ box.innerHTML=`<ul class="stops only">${stopHtml(items[0])}</ul>`; }
  else if(items.length<=5){ box.innerHTML=`<ul class="stops">${items.map(stopHtml).join("")}</ul>`; }
  else{
    box.innerHTML=parts.map((g,k)=>{
      if(!g.length) return "";
      const pl=g.filter(s=>s.place).map(s=>s.place.short), a=pl[0], b=pl[pl.length-1];
      const times=g.map(s=>s.arr||s.dep).filter(Boolean);
      const sum=g.length===1 ? (g[0].name||"") : a ? (a===b ? a : `${a} から ${b}`) : (times.length?`${times[0]}〜${times[times.length-1]}`:"");
      const on=openPart===k;
      return `<section class="part${on?" open":""}"><button type="button" data-k="${k}" aria-expanded="${on}"><b>${PART_NAMES[k]}</b><span>${escHtml(sum)}</span><em>${g.length}か所</em><i aria-hidden="true"></i></button><ul class="stops">${g.map(stopHtml).join("")}</ul></section>`;
    }).join("");
    box.querySelectorAll(".part > button").forEach(b=>b.onclick=()=>{
      const k=Number(b.dataset.k); openPart = openPart===k ? null : k;
      renderDay();
      const nb=box.querySelector(`.part > button[data-k="${k}"]`); if(nb) nb.focus({preventScroll:true});
    });
  }
  drawTripMap();
}

/* ---------- 旅の地図 ----------
   場所の名前に入っている市区町村名から、地図のどこかを割り出す。
   名前に市区町村が入っていない有名な場所は、ここに [県, 市区町村] を足せば地図に出る */
const PLACES={ "ユニバ":["大阪府","大阪市此花区"], "USJ":["大阪府","大阪市此花区"], "摩耶山":["兵庫県","神戸市灘区"], "三ノ宮":["兵庫県","神戸市中央区"], "三宮":["兵庫県","神戸市中央区"], "六甲道":["兵庫県","神戸市灘区"], "板宿":["兵庫県","神戸市須磨区"], "有馬温泉":["兵庫県","神戸市北区"], "湯村温泉":["兵庫県","新温泉町"], "太陽公園":["兵庫県","姫路市"], "砥峰":["兵庫県","神河町"], "淡路島":["兵庫県","淡路市"] };
const placeKey=s=>Object.keys(PLACES).find(k=>String(s).includes(k));
const prefShort=p=>p==="北海道"?p:p.slice(0,-1);
/* 旅の名前から県を探す：県名 → PLACES → 経県値シートの市区町村名（行った場所を優先） */
function tripPrefs(title){
  const s=String(title||"");
  const hit=KK_PREFS.map(p=>p[0]).filter(p=>s.includes(prefShort(p)));
  if(hit.length) return hit;
  const k=placeKey(s); if(k) return [PLACES[k][0]];
  let best=null;
  KK.rows.forEach(r=>{
    if(!r.pref || !r.name) return;
    // 「神戸市長田区」は「神戸」でも「長田」でも引ける。同じ名前なら市を町村より優先（神戸市と岐阜の神戸町など）
    const w=r.name.match(/^(.+)市(.+)区$/);
    const names=w ? [[w[1],50],[w[2],0]] : [[r.name.replace(/[市区町村]$/,""), /市$/.test(r.name)?50:0]];
    names.forEach(([n,bonus])=>{
      if(n.length<2 || !s.includes(n)) return;
      const score=(r.lv>0?100:0)+bonus+n.length;
      if(!best || score>best.score) best={score, pref:r.pref};
    });
  });
  return best?[best.pref]:[];
}
/* 旅全体で使う県（最大3つ）。立ち寄り先に「奈良市」のように正式名が入っていれば、その県も足す */
function mapPrefs(t){
  const out=tripPrefs(t.title), n={};
  t.dayList.forEach(d=>d.items.forEach(s=>{
    const k=placeKey(s.name); if(k){ n[PLACES[k][0]]=(n[PLACES[k][0]]||0)+1; return; }
    const r=KK.rows.find(r=>r.lv>0 && r.pref && r.name.length>2 && s.name.includes(r.name) && !(out.length && KK.rows.some(q=>q!==r && q.name===r.name && out.includes(q.pref))));
    if(r) n[r.pref]=(n[r.pref]||0)+1;
  }));
  Object.keys(n).sort((a,b)=>n[b]-n[a]).forEach(p=>{ if(!out.includes(p)) out.push(p); });
  return out.slice(0,3);
}

const TM={ token:0, key:"", geo:null, ready:null };
const TM_KX=Math.cos(35.5*Math.PI/180), tmXY=([x,y])=>[(x-135)*TM_KX*1000, (36-y)*1000];
/* 県の地図 → { units:{ "神戸市長田区":{...} }, svg } */
function buildTripGeo(geos){
  const units={}; let voids="";
  geos.forEach(geo=>(geo.features||[]).forEach(f=>{
    if(!f.geometry) return;
    const inf=kkFeatInfo(f.properties||{});
    const polys=f.geometry.type==="Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    const u=inf.real ? (units[inf.name]=units[inf.name]||{ city:inf.city, ward:inf.ward, name:inf.name, d:"", a:0 }) : null;
    polys.forEach(rings=>rings.forEach((r,i)=>{
      const q=r.map(tmXY), d="M"+q.map(p=>p[0].toFixed(1)+","+p[1].toFixed(1)).join("L")+"Z";
      if(!u){ voids+=d; return; }
      u.d+=d;
      if(i) return;
      let a=0,x=0,y=0;                         // いちばん大きい島の重心を代表点にする
      for(let j=0;j<q.length-1;j++){ const c=q[j][0]*q[j+1][1]-q[j+1][0]*q[j][1]; a+=c; x+=(q[j][0]+q[j+1][0])*c; y+=(q[j][1]+q[j+1][1])*c; }
      if(Math.abs(a)>u.a){ u.a=Math.abs(a); u.c=[x/3/a, y/3/a]; u.box=q.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[Infinity,Infinity,-Infinity,-Infinity]); }
    }));
  }));
  Object.keys(units).forEach(k=>{ if(!units[k].c) delete units[k]; });
  const list=Object.values(units);
  return { units, list, svg:`<path class="tm-m" d="${voids}"/>`+list.map(u=>`<path class="tm-m" data-u="${escHtml(u.name)}" d="${u.d}"/>`).join("") };
}
/* 名前 → 地図の場所 { short, c, units:[市区町村名...] }。いちばん長く一致した市区町村を採用 */
function findPlace(name, geo){
  const s=String(name||""), k=placeKey(s);
  const of=(short,us)=>({ short, units:us.map(u=>u.name), c:us.reduce((m,u)=>u.a>m.a?u:m).c, box:us.reduce((m,u)=>u.a>m.a?u:m).box });
  if(k && geo.units[PLACES[k][1]]) return of(k, [geo.units[PLACES[k][1]]]);
  let best=null;
  geo.list.forEach(u=>[[u.city,false],[u.ward,true]].forEach(([full,isWard])=>{
    if(!full) return;
    const base=full.replace(/[市区町村]$/,"");
    const len = s.includes(full) ? full.length : (base.length>1 && base!=="中央" && s.includes(base)) ? base.length : 0;
    if(len && (!best || len>best.len || (len===best.len && isWard && !best.isWard))) best={ len, isWard, full, base, city:u.city };
  }));
  if(!best) return null;
  return of(best.base.length>1?best.base:best.full, geo.list.filter(u=>best.isWard ? u.ward===best.full && u.city===best.city : u.city===best.full));
}
async function prepareTripMap(t){
  const token=++TM.token, box=document.getElementById("trip-map");
  await KK.ready;
  if(token!==TM.token) return;
  const prefs=mapPrefs(t), key=prefs.join();
  if(!prefs.length){ TM.geo=null; TM.key=""; box.innerHTML=""; box.hidden=true; return; }
  if(key!==TM.key){
    let geos;
    try{ geos=(await Promise.all(prefs.map(kkLoadGeo))).map(g=>g[0]); }
    catch(e){ if(token===TM.token){ TM.geo=null; TM.key=""; box.innerHTML=""; box.hidden=true; } return; }
    if(token!==TM.token) return;
    TM.geo=buildTripGeo(geos); TM.key=key;
    box.innerHTML=`<svg id="tm-svg" role="img" preserveAspectRatio="xMidYMid meet"><g>${TM.geo.svg}</g><g id="tm-over"></g></svg>`;
  }
  box.hidden=false;
  t.dayList.forEach(d=>d.items.forEach(s=>{ s.place=findPlace(s.name, TM.geo); }));
  // 立ち寄り先から場所が分からないときは、旅の名前の地名を使う（県名だけの旅は県全体を見せる）
  t.place = KK_PREFS.some(p=>String(t.title).includes(prefShort(p[0]))) ? null : findPlace(t.title, TM.geo);
  t.mapped=true;
  renderDay();
}
function drawTripMap(){
  const t=TRIPS[currentIdx], svg=document.getElementById("tm-svg"), box=document.getElementById("trip-map");
  if(!t || !t.mapped || !TM.geo || !svg || box.hidden || !box.clientWidth) return;
  const items=(t.dayList[currentDay]||{items:[]}).items, W=box.clientWidth, H=box.clientHeight;
  const pts=[];
  items.forEach(s=>{ if(s.place && (!pts.length || pts[pts.length-1].p.short!==s.place.short)) pts.push({ p:s.place, part:s.part }); });
  if(!pts.length && t.place) pts.push({ p:t.place, part:null });
  const on=new Set(); items.forEach(s=>{ if(s.place && (openPart==null || s.part===openPart)) s.place.units.forEach(u=>on.add(u)); });
  const weak=new Set(); items.forEach(s=>{ if(s.place) s.place.units.forEach(u=>weak.add(u)); });
  if(!weak.size && t.place) t.place.units.forEach(u=>on.add(u));
  const whole=!pts.length;
  svg.querySelectorAll("[data-u]").forEach(p=>{ const u=p.dataset.u; p.setAttribute("class", "tm-m"+(whole||on.has(u)?" on":weak.has(u)?" weak":"")); });

  // 表示範囲：回った場所が収まるように寄る
  const boxes = whole ? TM.geo.list.filter(u=>u.a>0).map(u=>u.box) : pts.map(({p})=>[p.c[0],p.c[1],p.c[0],p.c[1]]);
  let v=boxes.reduce((b,q)=>[Math.min(b[0],q[0]),Math.min(b[1],q[1]),Math.max(b[2],q[2]),Math.max(b[3],q[3])],[Infinity,Infinity,-Infinity,-Infinity]);
  const pad=whole?20:Math.max(70, 330-Math.max(v[2]-v[0], v[3]-v[1])*.5);
  v=[v[0]-pad, v[1]-pad*.8, v[2]+pad, v[3]+pad*.8];
  const px=Math.max((v[2]-v[0])/W, (v[3]-v[1])/H), vw=W*px, vh=H*px, x0=(v[0]+v[2]-vw)/2, y0=(v[1]+v[3]-vh)/2;
  svg.setAttribute("viewBox", [x0,y0,vw,vh].map(n=>n.toFixed(1)).join(" "));

  const act=openPart==null ? pts : pts.filter(p=>p.part===openPart);
  const ends=act.length ? [act[0], act[act.length-1]] : [];
  const lines=pts.slice(1).map((b,i)=>`<path class="tm-l${openPart!=null && b.part!==openPart?" off":""}" d="M${pts[i].p.c}L${b.p.c}"/>`).join("");
  const dots=pts.map(p=>`<circle cx="${p.p.c[0]}" cy="${p.p.c[1]}" r="${(ends.includes(p)?5:2.8)*px}"/>`).join("");
  let prev=null;
  const labels=ends.filter((p,i)=>ends.findIndex(q=>q.p.short===p.p.short)===i).map(({p})=>{
    const sx=(p.c[0]-x0)/px, sy=(p.c[1]-y0)/px;
    let left=sx+16+p.short.length*14>W-8;
    if(prev && Math.abs(prev.sy-sy)<18 && Math.abs(prev.sx-sx)<90) left=!prev.left;      // 2つが近いときは左右に分ける
    prev={sx,sy,left};
    return `<text x="${p.c[0]+(left?-10:10)*px}" y="${p.c[1]+4.5*px}" font-size="${13*px}" stroke-width="${3.5*px}"${left?' text-anchor="end"':""}>${escHtml(p.short)}</text>`;
  }).join("");
  document.getElementById("tm-over").innerHTML=lines+dots+labels;
  svg.setAttribute("aria-label", whole ? `${TM.key.replace(/,/g,"・")}の地図` : `回った場所：${pts.map(p=>p.p.short).join("、")}`);
}
window.addEventListener("resize", drawTripMap);

/* ---------- ヒストリー ---------- */
async function loadHistory(){
  let rows;
  try{ const r=await fetchCSV(URL_HISTORY); rows=cleanRows(r.data); }
  catch(e){
    document.getElementById("hist-list").innerHTML='<div class="loading">読み込みに失敗しました。ネットワーク環境をご確認ください。</div>';
    return;
  }
  const items=rows.map(o=>({ dateRaw:F(o,"日付"), dateObj:pd(F(o,"日付")), content:F(o,"内容") }))
                  .filter(x=>x.dateRaw || x.content);

  // 古い順（昇順）にソート
  items.sort((a,b)=>{
    if(!a.dateObj && !b.dateObj) return 0;
    if(!a.dateObj) return 1;
    if(!b.dateObj) return -1;
    return a.dateObj-b.dateObj;                 // 古い順
  });

  const body=document.getElementById("hist-list");
  if(!items.length){ body.innerHTML='<div class="loading">まだ記録がありません</div>'; return; }

  // 年ごとに見出しを付けて区切る
  const groups=[];
  items.forEach(it=>{
    const y=it.dateObj?`${it.dateObj.getFullYear()}年`:"日付不明";
    if(!groups.length || groups[groups.length-1].y!==y) groups.push({y, list:[]});
    groups[groups.length-1].list.push(it);
  });
  body.innerHTML=groups.map(g=>`
    <section class="hist-block"><h2 class="hist-year">${escHtml(g.y)}<span>${g.list.length}件</span></h2>
    <div class="hist-timeline">${g.list.map(it=>`
      <div class="hist-item">
        <div class="hist-date">${escHtml(it.dateRaw||"")}</div>
        <div class="hist-content">${escHtml(it.content||"")}</div>
      </div>`).join("")}</div></section>`).join("");
}

/* ---------- 掃除当番（サマリー部分のみ） ---------- */
async function loadCleaning(){
  const box=document.getElementById("clean-grid");
  let rows;
  try{ const r=await fetchCSVRaw(URL_CLEANING); rows=r.data; }
  catch(e){
    box.innerHTML='<div class="loading">読み込みに失敗しました。ネットワーク環境をご確認ください。</div>';
    return;
  }
  // サマリー表の行構成: 0=場所 1=担当者 2=頻度 3=実施回数 4=実施忘れ回数 5=最終実施日
  // 各行とも列0〜3はラベル用（結合セル）で、実データは列4以降に場所ごとに並ぶ
  const DATA_START_COL=4;
  const get=(r,c)=>(rows[r] && rows[r][c]!=null) ? String(rows[r][c]).trim() : "";

  const cols=[];
  for(let c=DATA_START_COL; get(0,c); c++) cols.push(c);

  if(!cols.length){ box.innerHTML='<div class="loading">データがありません</div>'; return; }

  const items=cols.map(c=>({
    name:get(0,c), person:get(1,c), freq:get(2,c),
    done:get(3,c), missed:get(4,c), last:get(5,c)
  }));

  box.innerHTML=items.map(it=>{
    const doneN=Number(it.done)||0, missedN=Number(it.missed)||0;
    const last=it.last
      ? `最終 <b>${shortDate(it.last)}</b>${agoText(it.last)?`（${agoText(it.last)}）`:""}`
      : `<span class="none-red">未実施</span>`;
    return `
    <div class="duty clean">
      <h2 class="duty-name">${escHtml(it.name)}</h2>
      <span class="duty-who${it.person?"":" none"}">${escHtml(it.person||"担当なし")}</span>
      <span class="duty-freq">${escHtml(it.freq||"")}</span>
      <span class="duty-last">${last}</span>
      <span class="duty-nums">
        <span class="${doneN===0?"zero":""}">実施<b>${doneN}</b></span>
        <span class="${missedN>0?"miss":"zero"}">忘れ<b>${missedN}</b></span>
      </span>
    </div>`;
  }).join("");
}

/* ---------- 家事当番（買い物・料理・ゴミ出し・洗濯・家計簿） ---------- */
async function loadKaji(){
  const box=document.getElementById("kaji-grid");
  let rows;
  try{ const r=await fetchCSV(URL_KAJI); rows=cleanRows(r.data); }
  catch(e){
    box.innerHTML='<div class="loading">読み込みに失敗しました。ネットワーク環境をご確認ください。</div>';
    return;
  }
  if(!rows.length){ box.innerHTML='<div class="loading">データがありません</div>'; return; }

  // No・日付以外の列＝家事の種類。列の並び順はCSVの見出し順をそのまま使う
  const chores=Object.keys(rows[0]).filter(k=>k!=="No" && k!=="日付");
  // "両方"のように複数人を表す語は、集計時に該当する全員へカウントする
  const MULTI_WORDS=["両方","全員"];
  const people=new Set();
  rows.forEach(r=>chores.forEach(c=>{
    const v=F(r,c);
    if(v && !MULTI_WORDS.includes(v)) people.add(v);
  }));

  const cards=chores.map(chore=>{
    const personCount={}, personLast={};
    people.forEach(p=>{ personCount[p]=0; personLast[p]=""; });
    rows.forEach(r=>{
      const v=F(r,chore);
      if(!v) return;
      const dateRaw=F(r,"日付");
      const d=pd(dateRaw);
      const targets = MULTI_WORDS.includes(v) ? Array.from(people) : [v];
      targets.forEach(p=>{
        personCount[p]=(personCount[p]||0)+1;
        const pd2=pd(personLast[p]);
        if(d && (!pd2 || d>pd2)) personLast[p]=dateRaw;
      });
    });
    return { chore, personCount, personLast };
  });

  // 人ごとの色はどのカードでも同じにする（並び順も固定）
  const PERSON_COLORS=["#4a8cf0","#f2b632","#1fa577","#e0558d"];
  const order=Array.from(people);
  const colorOf=p=>PERSON_COLORS[order.indexOf(p)%PERSON_COLORS.length];

  box.innerHTML=cards.map(c=>{
    const names=order.filter(p=>p in c.personCount);
    const total=names.reduce((s,p)=>s+c.personCount[p],0);
    const bar=total
      ? names.filter(p=>c.personCount[p]>0).map(p=>`<span style="flex:${c.personCount[p]};background:${colorOf(p)}"></span>`).join("")
      : "";
    const legend=names.map(p=>{
      const cnt=c.personCount[p], last=c.personLast[p];
      return `<span><i style="background:${colorOf(p)}"></i>${escHtml(p)} <b>${cnt}</b>${last?`<em>${shortDate(last)}</em>`:`<em class="none-red">未実施</em>`}</span>`;
    }).join("");
    return `<div class="duty chore">
      <h2 class="duty-name">${escHtml(c.chore)}</h2>
      <span class="duty-total">計<b>${total}</b>回</span>
      <div class="split" role="img" aria-label="${escHtml(names.map(p=>`${p} ${c.personCount[p]}回`).join("、"))}">${bar}</div>
      <div class="split-legend">${legend}</div>
    </div>`;
  }).join("");
}

/* ---------- 経県値マップ（全国・市区町村単位） ----------
   スプレッドシート列 : 団体コード / 都道府県名 / 市区町村名 / レベル / 日付 / メモ
   ・団体コード … 総務省「全国地方公共団体コード」の6桁（例 232017）。5桁でも可
   ・レベル     … 3：宿泊 / 2：訪問 / 1：通過（空欄＝未踏）。数字だけ・言葉だけでも可
   ・政令市の行（例: 名古屋市 231002）は、個別の記入がない配下の全区にまとめて反映
   地図データ : GEO_DIR に「{都道府県名}.geojson」「{都道府県名}_border.geojson」（国土数値情報 N03）
   ------------------------------------------------------------------------ */
const URL_KEIKEN = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRo5stnTOsjo7t3y-IsCX96ryADJWD0Es6eqRRyYlS99QgWqtLGRMGMCywYysxk47Q-q3nUqW0lea9A/pub?gid=612468389&single=true&output=csv";        // ← 経県値シートの公開CSV URL（他のURLと同じ「ウェブに公開→CSV」で取得）
const GEO_DIR = "geojson/";           // GeoJSON の置き場所。index.html と同じフォルダなら ""、geojson フォルダなら "geojson/"
const KK_PREF_DEFAULT = "兵庫県";   // 最初に表示する都道府県

/* 都道府県名と市区町村数（政令市は区単位。総務省 R6.1.1） */
const KK_PREFS=[["北海道",194],["青森県",40],["岩手県",33],["宮城県",39],["秋田県",25],["山形県",35],["福島県",59],["茨城県",44],["栃木県",25],["群馬県",35],["埼玉県",72],["千葉県",59],["東京都",62],["神奈川県",58],["新潟県",37],["富山県",15],["石川県",19],["福井県",17],["山梨県",27],["長野県",77],["岐阜県",42],["静岡県",39],["愛知県",69],["三重県",29],["滋賀県",19],["京都府",36],["大阪府",72],["兵庫県",49],["奈良県",39],["和歌山県",30],["鳥取県",19],["島根県",19],["岡山県",30],["広島県",30],["山口県",19],["徳島県",24],["香川県",17],["愛媛県",20],["高知県",34],["福岡県",72],["佐賀県",20],["長崎県",21],["熊本県",49],["大分県",18],["宮崎県",26],["鹿児島県",43],["沖縄県",41]];
const KK_REGIONS=[["北海道・東北",0,7],["関東",7,14],["中部",14,23],["近畿",23,30],["中国",30,35],["四国",35,39],["九州・沖縄",39,47]];
/* 全国図：日本の形に並べたマス目 [列, 行, 列の幅, 行の高さ]（KK_PREFS と同じ順） */
const KK_GRID=[[11,1,2,2],[11,3],[11,4],[11,5],[10,4],[10,5],[11,6],[12,7],[11,7],[10,7],[10,8,2],[12,8,1,2],[11,9],[10,9],[9,6,2],[8,6],[7,6],[7,7],[9,8],[9,7],[8,7],[9,9],[8,8],[8,9],[7,8],[6,8],[6,9],[5,8,1,2],[7,9],[7,10],[4,8],[3,8],[4,9],[3,9],[2,8,1,2],[6,12],[6,11],[5,11],[5,12],[2,10],[1,10],[1,11],[2,11],[3,10],[3,11],[2,12,2],[1,13]];
const KK_PREF_IDX={}; KK_PREFS.forEach((p,i)=>KK_PREF_IDX[p[0]]=i);
const kkPrefCode=pref=>String(KK_PREF_IDX[pref]+1).padStart(2,"0");
/* 政令市（5桁）→ 配下の区（5桁） */
const KK_WARDS=(o=>{ const m={}; Object.keys(o).forEach(k=>m[k]=o[k].split(" ")); return m; })({"01100":"01101 01102 01103 01104 01105 01106 01107 01108 01109 01110","04100":"04101 04102 04103 04104 04105","11100":"11101 11102 11103 11104 11105 11106 11107 11108 11109 11110","12100":"12101 12102 12103 12104 12105 12106","14100":"14101 14102 14103 14104 14105 14106 14107 14108 14109 14110 14111 14112 14113 14114 14115 14116 14117 14118","14130":"14131 14132 14133 14134 14135 14136 14137","14150":"14151 14152 14153","15100":"15101 15102 15103 15104 15105 15106 15107 15108","22100":"22101 22102 22103","22130":"22138 22139 22140","23100":"23101 23102 23103 23104 23105 23106 23107 23108 23109 23110 23111 23112 23113 23114 23115 23116","26100":"26101 26102 26103 26104 26105 26106 26107 26108 26109 26110 26111","27100":"27102 27103 27104 27106 27107 27108 27109 27111 27113 27114 27115 27116 27117 27118 27119 27120 27121 27122 27123 27124 27125 27126 27127 27128","27140":"27141 27142 27143 27144 27145 27146 27147","28100":"28101 28102 28105 28106 28107 28108 28109 28110 28111","33100":"33101 33102 33103 33104","34100":"34101 34102 34103 34104 34105 34106 34107 34108","40100":"40101 40103 40105 40106 40107 40108 40109","40130":"40131 40132 40133 40134 40135 40136 40137","43100":"43101 43102 43103 43104 43105"});

/* レベル（3段階）。遠くからでも見分けやすいよう色の種類を変え、暖かい色ほど深く関わった場所 */
const KK_LEVELS=[
  {lv:3, label:"宿泊", note:"1泊以上した",               color:"#d23a34", words:["宿泊","泊","住んだ","居住","住"]},
  {lv:2, label:"訪問", note:"観光や用事で歩き回った",     color:"#f2b632", words:["訪問","訪れ","観光","遊んだ","降り立った","降りた"]},
  {lv:1, label:"通過", note:"電車や車で通っただけ",       color:"#8ec5e8", words:["通過","乗り換え"]},
  {lv:0, label:"未踏", note:"行ったことがない",           color:"#343c40", words:["未踏","なし"]}
];
KK_LEVELS.forEach(l=>l.tag=`${l.lv}：${l.label}`);
const KK_MAX=KK_LEVELS[0].lv;
const KK_BY_LV={}; KK_LEVELS.forEach(l=>KK_BY_LV[l.lv]=l);
const KK={ rows:[], note:"", pref:null, feats:[], byCode:{}, rec:{}, selected:null, filter:null,
           home:null, limit:null, minW:1, view:null, anim:0, geoCache:{}, token:0 };
KK.ready=new Promise(r=>{ KK.setReady=r; });      // 経県値シートを読み終えたら（失敗でも）完了

const kkZen2Han=s=>String(s||"").replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0));
function kkNormName(s){ return String(s||"").replace(/[\s\u3000]/g,""); }
function kkParseLevel(v){
  const s=kkNormName(v);
  if(!s) return 0;
  const n=kkZen2Han(s);
  const m=n.match(/^(\d+)/);   // 「3」「3：泊まった」など先頭の数字を優先
  if(m) return Math.max(0, Math.min(KK_MAX, Number(m[1])));
  const hit=KK_LEVELS.find(l=>l.words.some(w=>s.includes(w)));
  return hit?hit.lv:0;
}
function kkCheckDigitOK(c6){
  const s=[6,5,4,3,2].reduce((a,w,i)=>a+Number(c6[i])*w,0);
  return Number(c6[5])===(11-s%11)%10;
}
/* シートの1行 → { code(5桁), pref, name, lv, memo, date } */
function kkNormRow(o){
  const raw=kkZen2Han(F(o,"団体コード")).replace(/\D/g,"");
  let pref=kkNormName(F(o,"都道府県名"));
  const name=kkNormName(F(o,"市区町村名"));
  if(KK_PREF_IDX[pref]==null) pref="";
  // 6桁は先頭5桁。5桁は「本来の5桁」か「先頭の0が消えた6桁（01〜09の道県）」のどちらか
  const cands = raw.length===6 ? [raw.slice(0,5)]
              : raw.length===5 ? (kkCheckDigitOK("0"+raw) ? [("0"+raw).slice(0,5), raw] : [raw, ("0"+raw).slice(0,5)])
              : [];
  let code="";
  if(pref){ code=cands.find(c=>c.startsWith(kkPrefCode(pref)))||""; }
  else if(cands.length){
    code=cands.find(c=>KK_PREFS[Number(c.slice(0,2))-1])||"";
    if(code) pref=KK_PREFS[Number(code.slice(0,2))-1][0];
  }
  if(!code && !name) return null;
  return { code, pref, name, lv:kkParseLevel(F(o,"レベル")||F(o,"状態")), memo:F(o,"メモ"), date:F(o,"日付") };
}

/* ある都道府県の記録を市区町村コードごとにまとめる。feats があれば名前だけの行も地図の形に結びつける */
function kkPrefRecords(pref, feats){
  const byCode={}, byName={}, parents=[];
  const nameIdx={}; (feats||[]).forEach(f=>{ if(f.real){ nameIdx[kkNormName(f.name)]=f.code; if(!f.ward) nameIdx[kkNormName(f.city)]=f.code; } });
  const put=(map,key,r)=>{
    const cur=map[key];
    if(!cur || r.lv>cur.lv) map[key]={lv:r.lv, memo:r.memo, date:r.date};
    else if(r.lv===cur.lv){ if(!cur.memo && r.memo) cur.memo=r.memo; if(!cur.date && r.date) cur.date=r.date; }
  };
  KK.rows.forEach(r=>{
    if(r.pref!==pref && !(r.pref==="" && feats)) return;
    if(r.code && KK_WARDS[r.code]){ parents.push(r); return; }
    if(r.code){ put(byCode, r.code, r); return; }
    if(feats){ const c=nameIdx[r.name]; if(c) put(byCode, c, r); }
    else put(byName, r.name, r);
  });
  // 政令市の行は、個別の記入がない区だけに反映（政令市の行が複数あれば高いほう）
  const fromParent={};
  parents.forEach(r=>KK_WARDS[r.code].forEach(w=>{ if(!byCode[w]) put(fromParent, w, r); }));
  Object.assign(byCode, fromParent);
  return { byCode, byName };
}

function fetchJSON(url){ return fetch(encodeURI(url)).then(r=>{ if(!r.ok) throw new Error("HTTP "+r.status); return r.json(); }); }
function kkLoadGeo(pref){
  if(!KK.geoCache[pref]){
    KK.geoCache[pref]=Promise.all([
      fetchJSON(`${GEO_DIR}${pref}.geojson`),
      fetchJSON(`${GEO_DIR}${pref}_border.geojson`).catch(()=>null)
    ]).catch(e=>{ delete KK.geoCache[pref]; throw e; });
  }
  return KK.geoCache[pref];
}

async function loadKeiken(){
  // 都道府県セレクト
  const sel=document.getElementById("kk-pref-sel");
  sel.innerHTML=KK_REGIONS.map(([rg,a,b])=>`<optgroup label="${rg}">${
    KK_PREFS.slice(a,b).map(([p])=>`<option value="${p}">${p}</option>`).join("")}</optgroup>`).join("");
  sel.onchange=()=>kkShowPref(sel.value);
  document.querySelectorAll(".kk-ctrl button").forEach(b=>b.addEventListener("click", ()=>{
    if(!KK.home || !document.getElementById("kk-svg")) return;
    const z=b.dataset.z;
    if(z==="in") kkZoomBy(1.6); else if(z==="out") kkZoomBy(1/1.6); else kkZoomTo(KK.home.slice());
  }));

  if(!URL_KEIKEN){
    KK.note="スプレッドシートがまだつながっていません。app.js の URL_KEIKEN に経県値シートの公開CSVのURLを入れると、地図に色が付きます。";
  }else{
    try{
      // 1行目に説明書きがあっても大丈夫なよう、「団体コード」がある行を見出しとして探す
      const r=await fetchCSVRaw(URL_KEIKEN);
      const data=r.data||[];
      const hi=data.findIndex(row=>(row||[]).some(c=>String(c).replace(/^\uFEFF/,"").trim()==="団体コード"));
      if(hi<0) throw new Error("見出し行（団体コード）が見つかりません");
      const head=data[hi].map(c=>String(c).replace(/^\uFEFF/,"").trim());
      KK.rows=data.slice(hi+1).map(row=>{ const o={}; head.forEach((k,i)=>{ if(k) o[k]=(row||[])[i]; }); return o; })
                  .map(kkNormRow).filter(Boolean);
    }
    catch(e){ KK.note="経県値シートを読み込めませんでした。シートが「ウェブに公開」されているか、URLが正しいかを確認してください。"; }
  }
  KK.setReady();
  kkRenderNation();
  kkShowPref(KK_PREF_IDX[KK_PREF_DEFAULT]!=null ? KK_PREF_DEFAULT : "東京都");
}

/* ---- 全国のまとめ（都道府県ごとの最高レベル＝本家の経県値） ---- */
function kkRenderNation(){
  let nationScore=0, prefVisited=0, muniVisited=0, muniTotal=0;
  const tiles=KK_PREFS.map(([pref,total])=>{
    const {byCode,byName}=kkPrefRecords(pref, null);
    const vals=Object.values(byCode).concat(Object.values(byName));
    const max=vals.reduce((m,v)=>Math.max(m,v.lv),0);
    const visited=Math.min(total, vals.filter(v=>v.lv>0).length);
    nationScore+=max; if(max>0) prefVisited++; muniVisited+=visited; muniTotal+=total;
    return { pref, total, max, visited };
  });
  document.getElementById("kk-nation-stats").innerHTML=`
    <div class="jp-score"><span>全国の経県値</span><strong>${nationScore}</strong><em>/ ${KK_PREFS.length*KK_MAX}点</em></div>
    <div class="jp-sub">都道府県 <strong>${prefVisited}</strong> / ${KK_PREFS.length}</div>
    <div class="jp-sub">市区町村 <strong>${muniVisited}</strong> / ${muniTotal}</div>`;
  document.getElementById("kk-nation").innerHTML=`<div class="jp-grid">${tiles.map((t,i)=>{
    const [c,r,w=1,h=1]=KK_GRID[i], short=t.pref==="北海道"?t.pref:t.pref.slice(0,-1);
    return `<button type="button" class="kk-tile lv${t.max}${t.pref===KK.pref?" active":""}" data-pref="${t.pref}" title="${t.pref} ${t.visited}/${t.total}市区町村" aria-label="${t.pref}：${KK_BY_LV[t.max].tag}、${t.visited}/${t.total}市区町村" style="grid-area:${r}/${c}/span ${h}/span ${w};--c:${KK_BY_LV[t.max].color}"><span class="kk-tile-name${short.length>2&&w===1?" s3":""}">${short}</span><span class="kk-tile-n">${t.visited}/${t.total}</span></button>`;
  }).join("")}</div>`;
  document.querySelectorAll(".kk-tile").forEach(b=>b.onclick=()=>{
    kkShowPref(b.dataset.pref);
    const a=document.getElementById("kk-pref-anchor"), nav=document.querySelector("nav");
    window.scrollTo({ top:Math.max(0, window.scrollY+a.getBoundingClientRect().top-(nav?nav.offsetHeight:0)-8), behavior:prefersReduced()?"auto":"smooth" });
  });
  const noteEl=document.getElementById("kk-note");
  noteEl.hidden=!KK.note; noteEl.textContent=KK.note||"";
}

/* ---- 都道府県を切り替え ---- */
async function kkShowPref(pref){
  const token=++KK.token;
  KK.pref=pref; KK.selected=null; KK.filter=null;
  document.getElementById("kk-pref-sel").value=pref;
  document.querySelectorAll(".kk-tile").forEach(t=>t.classList.toggle("active", t.dataset.pref===pref));
  document.getElementById("kk-info").innerHTML='<p class="kk-info-empty">地図の市区町村をタップすると、ここに記録が表示されます。</p>';
  const mapEl=document.getElementById("kk-map");
  mapEl.innerHTML='<div class="loading">読み込み中…</div>';
  let geo, border;
  try{ [geo, border]=await kkLoadGeo(pref); }
  catch(e){
    if(token!==KK.token) return;
    KK.feats=[]; KK.byCode={}; KK.rec={};
    mapEl.innerHTML=`<div class="loading">${escHtml(pref)}の地図データがありません。<br>「${escHtml(GEO_DIR+pref)}.geojson」を置き、Webサーバー経由（GitHub Pages など）で開いてください。</div>`;
    ["kk-stats","kk-legend","kk-list"].forEach(id=>document.getElementById(id).innerHTML="");
    return;
  }
  if(token!==KK.token) return;
  kkBuildMap(geo, border);
  KK.rec=kkPrefRecords(pref, KK.feats).byCode;
  kkRenderPref();
}

/* ---- GeoJSON → SVG ---- */
function kkEachCoord(geom, fn){
  const walk=a=>{ if(typeof a[0]==="number") fn(a); else a.forEach(walk); };
  walk(geom.coordinates);
}
/* N03 の版による属性の違いを吸収（政令市の区が N03_005 か N03_003+N03_004 か） */
function kkFeatInfo(p){
  const code=String(p.N03_007||"").replace(/\D/g,"").padStart(5,"0");
  let city=p.N03_004||"", ward=p.N03_005||"";
  if(!ward && p.N03_003 && /市$/.test(p.N03_003) && /区$/.test(city)){ ward=city; city=p.N03_003; }
  const real=!!city && city!=="所属未定地" && !/000$/.test(code);
  return { code, city, ward, name:city+ward, real };
}
function kkBuildMap(geo, border){
  const src=(geo.features||[]).filter(f=>f.geometry);
  // 古い N03 は島ごとに別フィーチャーなので、コード単位にまとめる
  const groups={}, order=[];
  src.forEach((f,i)=>{
    const inf=kkFeatInfo(f.properties||{});
    const key=inf.real ? inf.code : "void"+i;
    if(!groups[key]){ groups[key]={...inf, geoms:[]}; order.push(key); }
    groups[key].geoms.push(f.geometry);
  });
  const feats=order.map(k=>groups[k]);

  // 中心から極端に離れた島（小笠原など）は「主な範囲」から外す
  const lats=[]; src.forEach(f=>kkEachCoord(f.geometry,([,y])=>lats.push(y)));
  lats.sort((a,b)=>a-b);
  const kx=Math.cos((lats[Math.floor(lats.length/2)]||35)*Math.PI/180);
  feats.forEach(f=>{
    const b=[Infinity,Infinity,-Infinity,-Infinity];
    f.geoms.forEach(g=>kkEachCoord(g,([x,y])=>{ x*=kx; y=-y; if(x<b[0])b[0]=x; if(y<b[1])b[1]=y; if(x>b[2])b[2]=x; if(y>b[3])b[3]=y; }));
    f.rb=b; f.cx=(b[0]+b[2])/2; f.cy=(b[1]+b[3])/2;
  });
  const med=a=>{ const s=a.slice().sort((x,y)=>x-y); return s[Math.floor(s.length/2)]||0; };
  const reals=feats.filter(f=>f.real && isFinite(f.cx));
  const mx=med(reals.map(f=>f.cx)), my=med(reals.map(f=>f.cy));
  reals.forEach(f=>f.dist=Math.hypot(f.cx-mx, f.cy-my));
  const md=Math.max(med(reals.map(f=>f.dist)), 0.05);
  const union=list=>list.reduce((b,f)=>[Math.min(b[0],f.rb[0]),Math.min(b[1],f.rb[1]),Math.max(b[2],f.rb[2]),Math.max(b[3],f.rb[3])],[Infinity,Infinity,-Infinity,-Infinity]);
  const fullR=union(feats.filter(f=>isFinite(f.cx)));
  let mainR=union(reals.filter(f=>f.dist<=md*4));
  const area=b=>(b[2]-b[0])*(b[3]-b[1]);
  const trimmed = area(fullR) > area(mainR)*1.6;
  if(!trimmed) mainR=fullR;

  // 主な範囲の幅を 1000 とする座標系
  const S=1000/Math.max(mainR[2]-mainR[0], 1e-6);
  const P=([lon,lat])=>[ +((lon*kx-mainR[0])*S).toFixed(2), +((-lat-mainR[1])*S).toFixed(2) ];
  const toBox=r=>[(r[0]-mainR[0])*S, (r[1]-mainR[1])*S, (r[2]-mainR[0])*S, (r[3]-mainR[1])*S];
  const lineStr=(pts,close)=>pts.map((c,i)=>{ const [x,y]=P(c); return (i?"L":"M")+x+","+y; }).join("")+(close?"Z":"");
  const ringStr=r=>r.map((p,i)=>(i?"L":"M")+p[0]+","+p[1]).join("")+"Z";
  feats.forEach(f=>{
    // 投影済みのポリゴン [[ring...]...]
    const polys=[];
    f.geoms.forEach(g=>{
      const ps = g.type==="Polygon" ? [g.coordinates] : g.type==="MultiPolygon" ? g.coordinates : [];
      ps.forEach(rings=>polys.push(rings.map(r=>r.map(P))));
    });
    f.d=polys.map(rings=>rings.map(ringStr).join("")).join("");
    f.box=toBox(f.rb);
    // 名前の位置：いちばん大きい島の「内側でいちばん広く空いている点」（形がいびつでも区域内に収まる）
    if(f.real && polys.length){
      const big=polys.reduce((a,b)=>Math.abs(kkRingArea(b[0]))>Math.abs(kkRingArea(a[0]))?b:a);
      const [lx,ly,lr]=kkPolylabel(big);
      f.lx=lx; f.ly=ly; f.lr=lr; f.label=f.ward||f.city;
    }
    delete f.geoms;
  });
  KK.feats=feats;
  KK.byCode={}; feats.forEach(f=>{ if(f.real) KK.byCode[f.code]=f; });

  // 表示範囲：最初は「主な範囲」。縮小は離島まで全部入るところまで、拡大は 16 倍まで
  const pad=(b,m)=>[b[0]-m, b[1]-m, (b[2]-b[0])+m*2, (b[3]-b[1])+m*2];
  const mainBox=pad(toBox(mainR), 14);
  const fb=toBox(fullR);
  KK.home=mainBox;
  KK.limit=kkFitAspect(pad(fb, Math.max(fb[2]-fb[0], fb[3]-fb[1])*0.06), mainBox);
  KK.minW=mainBox[2]/16;
  KK.view=mainBox.slice();

  let borderD="";
  if(border && border.features){
    border.features.forEach(f=>{
      const g=f.geometry; if(!g) return;
      const lines = g.type==="LineString" ? [g.coordinates] : g.type==="MultiLineString" ? g.coordinates
                  : g.type==="Polygon" ? g.coordinates : g.type==="MultiPolygon" ? g.coordinates.flat() : [];
      borderD+=lines.map(l=>lineStr(l,false)).join("");
    });
  }
  const paths=feats.map(f=> f.real
    ? `<path class="kk-muni" data-code="${f.code}" d="${f.d}" tabindex="0" role="button" aria-label="${escHtml(f.name)}"></path>`
    : `<path class="kk-muni kk-void" d="${f.d}" aria-hidden="true"></path>`).join("");
  document.getElementById("kk-map").innerHTML=
    `<svg id="kk-svg" viewBox="${KK.view.join(" ")}" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="${escHtml(KK.pref)}の市区町村 経県値マップ">
      <g id="kk-munis">${paths}</g>
      ${borderD?`<path class="kk-border" d="${borderD}"></path>`:""}
      <g id="kk-labels" class="kk-labels" aria-hidden="true">${feats.filter(f=>f.label).map(f=>
        `<text x="${f.lx.toFixed(1)}" y="${f.ly.toFixed(1)}" data-code="${f.code}">${escHtml(f.label)}</text>`).join("")}</g>
    </svg>`;
  kkBindMap();
  kkUpdateLabels();
  if(window.ResizeObserver){
    if(KK.ro) KK.ro.disconnect();
    KK.ro=new ResizeObserver(()=>kkUpdateLabels());
    KK.ro.observe(document.getElementById("kk-svg"));
  }
}

function kkBindMap(){
  const svg=document.getElementById("kk-svg");
  const tip=document.getElementById("kk-tip");
  const wrap=document.getElementById("kk-mapwrap");
  const codeOf=t=>t && t.classList && t.classList.contains("kk-muni") ? t.dataset.code : null;
  svg.addEventListener("click", e=>{ if(KK.dragged){ KK.dragged=false; return; } const c=codeOf(e.target); if(c) kkSelect(c); });
  kkBindPanZoom(svg);
  svg.addEventListener("keydown", e=>{
    if(e.key!=="Enter" && e.key!==" ") return;
    const c=codeOf(e.target); if(c){ e.preventDefault(); kkSelect(c); }
  });
  svg.addEventListener("pointermove", e=>{
    const c=codeOf(e.target);
    if(e.pointerType!=="mouse" || !c){ tip.hidden=true; return; }
    const f=KK.byCode[c], l=KK_BY_LV[kkLv(c)];
    tip.innerHTML=`<span class="kk-sw" style="background:${l.color}"></span>${escHtml(f.name)}<em>${l.tag}</em>`;
    const r=wrap.getBoundingClientRect();
    tip.hidden=false;
    tip.style.left=Math.max(6, Math.min(e.clientX-r.left+14, r.width-tip.offsetWidth-6))+"px";
    tip.style.top=(e.clientY-r.top+16)+"px";
  });
  svg.addEventListener("pointerleave", ()=>{ tip.hidden=true; });
}


/* ---- 市区町村名ラベル ---- */
const KK_LABEL_PX=11;   // 画面上の文字の大きさ（px）。拡大縮小しても一定
function kkRingArea(r){ let a=0; for(let i=0,j=r.length-1;i<r.length;j=i++) a+=(r[j][0]-r[i][0])*(r[j][1]+r[i][1]); return a/2; }
function kkSegDist2(px,py,a,b){
  let x=a[0], y=a[1], dx=b[0]-x, dy=b[1]-y;
  if(dx||dy){ const t=((px-x)*dx+(py-y)*dy)/(dx*dx+dy*dy); if(t>1){ x=b[0]; y=b[1]; } else if(t>0){ x+=dx*t; y+=dy*t; } }
  dx=px-x; dy=py-y; return dx*dx+dy*dy;
}
/* 点からポリゴン境界までの距離（内側なら正、外側なら負） */
function kkPointDist(x,y,poly){
  let inside=false, min=Infinity;
  poly.forEach(r=>{
    for(let i=0,j=r.length-1;i<r.length;j=i++){
      const a=r[i], b=r[j];
      if((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
      min=Math.min(min, kkSegDist2(x,y,a,b));
    }
  });
  return (inside?1:-1)*Math.sqrt(min);
}
/* polylabel（到達不能極）：ポリゴン内でもっとも境界から遠い点 → [x, y, 半径] */
function kkPolylabel(poly){
  const outer=poly[0];
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  outer.forEach(([x,y])=>{ if(x<x0)x0=x; if(y<y0)y0=y; if(x>x1)x1=x; if(y>y1)y1=y; });
  const w=x1-x0, h=y1-y0, size=Math.min(w,h);
  if(!size) return [x0,y0,0];
  const precision=Math.max(size/40, 0.3);
  const cell=(x,y,hh)=>{ const d=kkPointDist(x,y,poly); return {x,y,h:hh,d,max:d+hh*Math.SQRT2}; };
  const q=[];
  for(let x=x0;x<x1;x+=size) for(let y=y0;y<y1;y+=size) q.push(cell(x+size/2,y+size/2,size/2));
  let best=cell(x0+w/2, y0+h/2, 0);
  // 重心も候補に
  let cx=0,cy=0,ca=0;
  for(let i=0,j=outer.length-1;i<outer.length;j=i++){ const a=outer[i],b=outer[j],f=a[0]*b[1]-b[0]*a[1]; cx+=(a[0]+b[0])*f; cy+=(a[1]+b[1])*f; ca+=f*3; }
  if(ca){ const c=cell(cx/ca, cy/ca, 0); if(c.d>best.d) best=c; }
  let guard=0;
  while(q.length && guard++<4000){
    let mi=0; for(let i=1;i<q.length;i++) if(q[i].max>q[mi].max) mi=i;
    const c=q.splice(mi,1)[0];
    if(c.d>best.d) best=c;
    if(c.max-best.d<=precision) continue;
    const hh=c.h/2;
    q.push(cell(c.x-hh,c.y-hh,hh), cell(c.x+hh,c.y-hh,hh), cell(c.x-hh,c.y+hh,hh), cell(c.x+hh,c.y+hh,hh));
  }
  return [best.x, best.y, Math.max(best.d,0)];
}
/* 今の拡大率で、区域に収まる名前だけを表示する */
function kkUpdateLabels(){
  const svg=document.getElementById("kk-svg"), g=document.getElementById("kk-labels");
  if(!svg || !g || !KK.view) return;
  const r=svg.getBoundingClientRect();
  if(!r.width) return;                                  // ページ非表示中
  const ppu=Math.min(r.width/KK.view[2], r.height/KK.view[3]);   // 1単位あたりの画面px
  const fs=KK_LABEL_PX/ppu;
  g.setAttribute("font-size", fs.toFixed(3));
  g.setAttribute("stroke-width", (fs*0.3).toFixed(3));
  g.querySelectorAll("text").forEach(t=>{
    const f=KK.byCode[t.dataset.code]; if(!f) return;
    const diam=f.lr*2*ppu, textW=f.label.length*KK_LABEL_PX;
    t.classList.toggle("off", !(diam>=KK_LABEL_PX*1.3 && diam>=textW*0.7));
  });
}

/* 拡大しても地図の縦横比（＝表示の高さ）が変わらないよう、全体表示と同じ比率に広げる */
function kkFitAspect(b, ref){
  const ar=ref[2]/ref[3];
  let [x,y,w,h]=b;
  if(w/h<ar){ const nw=h*ar; x-=(nw-w)/2; w=nw; } else { const nh=w/ar; y-=(nh-h)/2; h=nh; }
  return [x,y,w,h];
}

/* ---- 拡大・縮小・移動 ----
   PC：ホイールで拡大縮小、ドラッグで移動、ダブルクリックで拡大
   スマホ：2本指で拡大縮小、1本指で移動
   ボタン：＋ / − / 元に戻す */
function kkClampView(v){
  let [x,y,w,h]=v;
  const ar=KK.home[2]/KK.home[3];
  w=Math.max(KK.minW, Math.min(KK.limit[2], w)); h=w/ar;
  // 表示の中心が地図の範囲から出ないように
  const L=KK.limit, cx=Math.max(L[0], Math.min(L[0]+L[2], x+v[2]/2)), cy=Math.max(L[1], Math.min(L[1]+L[3], y+v[3]/2));
  return [cx-w/2, cy-h/2, w, h];
}
function kkSetView(v){
  const svg=document.getElementById("kk-svg"); if(!svg) return;
  KK.view=v;
  svg.setAttribute("viewBox", v.map(n=>n.toFixed(2)).join(" "));
  kkUpdateLabels();
}
/* 画面上の点 → 地図の座標 */
function kkClientToMap(svg, cx, cy){
  const r=svg.getBoundingClientRect(), v=KK.view;
  const s=Math.min(r.width/v[2], r.height/v[3]);
  const ox=(r.width-v[2]*s)/2, oy=(r.height-v[3]*s)/2;
  return [v[0]+(cx-r.left-ox)/s, v[1]+(cy-r.top-oy)/s, s];
}
/* (ux,uy) を動かさずに factor 倍に拡大 */
function kkZoomAt(ux, uy, factor, base){
  const v=base||KK.view;
  const nw=v[2]/factor, k=nw/v[2];
  return kkClampView([ux-(ux-v[0])*k, uy-(uy-v[1])*k, nw, v[3]*k]);
}
function kkZoomBy(factor){
  const v=KK.view;
  kkZoomTo(kkZoomAt(v[0]+v[2]/2, v[1]+v[3]/2, factor));
}
function kkBindPanZoom(svg){
  const pts=new Map();
  let start=null;     // ジェスチャー開始時の状態
  const snapshot=()=>{
    const list=[...pts.values()];
    const c = list.length>1 ? [(list[0].x+list[1].x)/2, (list[0].y+list[1].y)/2] : [list[0].x, list[0].y];
    const d = list.length>1 ? Math.hypot(list[0].x-list[1].x, list[0].y-list[1].y) : 0;
    start={ view:KK.view.slice(), c, d, n:list.length, moved:false };
  };
  svg.addEventListener("pointerdown", e=>{
    if(e.button>0) return;
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    cancelAnimationFrame(KK.anim);
    snapshot();
  });
  svg.addEventListener("pointermove", e=>{
    if(!pts.has(e.pointerId) || !start) return;
    pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const list=[...pts.values()];
    const c = list.length>1 ? [(list[0].x+list[1].x)/2, (list[0].y+list[1].y)/2] : [list[0].x, list[0].y];
    if(!start.moved && Math.hypot(c[0]-start.c[0], c[1]-start.c[1])<5 && list.length<2) return;
    if(!start.moved){ start.moved=true; try{ svg.setPointerCapture(e.pointerId); }catch(_){} svg.classList.add("dragging"); document.getElementById("kk-tip").hidden=true; }
    const r=svg.getBoundingClientRect(), v0=start.view;
    const s=Math.min(r.width/v0[2], r.height/v0[3]);
    // 移動（開始時の表示から、指の移動ぶんずらす）
    let v=[v0[0]-(c[0]-start.c[0])/s, v0[1]-(c[1]-start.c[1])/s, v0[2], v0[3]];
    // 2本指なら拡大縮小
    if(list.length>1 && start.d>0){
      const d=Math.hypot(list[0].x-list[1].x, list[0].y-list[1].y);
      const ox=(r.width-v0[2]*s)/2, oy=(r.height-v0[3]*s)/2;
      const ux=v[0]+(c[0]-r.left-ox)/s, uy=v[1]+(c[1]-r.top-oy)/s;
      v=kkZoomAt(ux, uy, d/start.d, v);
    }
    kkSetView(kkClampView(v));
  });
  const end=e=>{
    if(!pts.has(e.pointerId)) return;
    if(start && start.moved) KK.dragged=true;
    pts.delete(e.pointerId);
    svg.classList.remove("dragging");
    if(pts.size){ snapshot(); start.moved=true; } else start=null;
    setTimeout(()=>{ KK.dragged=false; }, 0);
  };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
  svg.addEventListener("wheel", e=>{
    e.preventDefault();
    const [ux,uy]=kkClientToMap(svg, e.clientX, e.clientY);
    const factor=Math.exp(-e.deltaY*(e.deltaMode===1?0.05:0.0022));
    cancelAnimationFrame(KK.anim);
    kkSetView(kkZoomAt(ux, uy, factor));
  }, { passive:false });
  svg.addEventListener("dblclick", e=>{
    e.preventDefault();
    const [ux,uy]=kkClientToMap(svg, e.clientX, e.clientY);
    kkZoomTo(kkZoomAt(ux, uy, 2));
  });
}
/* 一覧から選んだとき：名前が見えないほど小さければ、その市区町村まで寄る */
function kkFocus(code){
  const f=KK.byCode[code]; if(!f) return;
  const t=document.querySelector(`#kk-labels text[data-code="${code}"]`);
  const b=f.box, cx=(b[0]+b[2])/2, cy=(b[1]+b[3])/2;
  const v=KK.view;
  const inView = cx>v[0] && cx<v[0]+v[2] && cy>v[1] && cy<v[1]+v[3];
  if(t && !t.classList.contains("off") && inView) return;
  const w=Math.max((b[2]-b[0])*3.2, (b[3]-b[1])*3.2*KK.home[2]/KK.home[3]);
  const nw=Math.min(v[2], w);
  kkZoomTo(kkClampView([cx-nw/2, cy-nw*KK.home[3]/KK.home[2]/2, nw, nw*KK.home[3]/KK.home[2]]));
}
function kkZoomTo(target){
  const svg=document.getElementById("kk-svg"); if(!svg) return;
  const from=KK.view.slice();
  const set=v=>kkSetView(v);
  cancelAnimationFrame(KK.anim);
  if(prefersReduced()){ set(target.slice()); return; }
  const t0=performance.now(), dur=420;
  const step=now=>{
    const t=Math.min(1,(now-t0)/dur), e=1-Math.pow(1-t,3);
    set(from.map((v,i)=>v+(target[i]-v)*e));
    if(t<1) KK.anim=requestAnimationFrame(step);
  };
  KK.anim=requestAnimationFrame(step);
}

/* ---- 都道府県ごとの描画 ---- */
function kkLv(code){ return (KK.rec[code]||{}).lv||0; }

function kkRenderPref(){
  const real=KK.feats.filter(f=>f.real);
  const total=real.length;
  const count={}; KK_LEVELS.forEach(l=>count[l.lv]=0);
  let score=0;
  real.forEach(f=>{ const lv=kkLv(f.code); count[lv]++; score+=lv; });
  const visited=total-count[0];

  document.querySelectorAll("#kk-svg .kk-muni[data-code]").forEach(p=>{
    const c=p.dataset.code, l=KK_BY_LV[kkLv(c)];
    p.style.fill=l.color;
    p.setAttribute("aria-label", `${KK.byCode[c].name}、${l.tag}`);
    p.classList.toggle("dim", KK.filter!=null && kkLv(c)!==KK.filter);
  });

  document.getElementById("kk-stats").innerHTML=`
    <div class="stat">経県値 <strong>${score}</strong> / ${total*KK_MAX}点</div>
    <div class="stat">市区町村 <strong>${visited}</strong> / ${total}</div>
    <div class="stat">制覇率 <strong>${total?Math.round(visited/total*100):0}</strong>%</div>`;

  document.getElementById("kk-legend").innerHTML=KK_LEVELS.slice().reverse().map(l=>`
    <button type="button" class="kk-leg${KK.filter===l.lv?" active":""}" data-lv="${l.lv}" aria-pressed="${KK.filter===l.lv}" title="${l.note}">
      <span class="kk-sw" style="background:${l.color}"></span>${l.tag}<span class="kk-leg-n">${count[l.lv]}</span>
    </button>`).join("");
  document.querySelectorAll(".kk-leg").forEach(b=>b.onclick=()=>{
    const lv=Number(b.dataset.lv);
    KK.filter = KK.filter===lv ? null : lv;
    kkRenderPref();
  });

  // 一覧（レベルの高い順。未踏は折りたたみ）
  const chip=f=>`<button type="button" class="kk-chip" data-code="${f.code}">${escHtml(f.name)}</button>`;
  document.getElementById("kk-list").innerHTML=KK_LEVELS.map(l=>{
    const fs=real.filter(f=>kkLv(f.code)===l.lv).sort((a,b)=>a.code<b.code?-1:1);
    if(!fs.length) return "";
    const head=`<span class="kk-sw" style="background:${l.color}"></span>${l.tag}<span class="kk-leg-n">${fs.length}</span>`;
    const body=`<div class="kk-chips">${fs.map(chip).join("")}</div>`;
    return l.lv===0
      ? `<details class="kk-group"><summary class="kk-group-head">${head}</summary>${body}</details>`
      : `<div class="kk-group"><div class="kk-group-head">${head}</div>${body}</div>`;
  }).join("");
  document.querySelectorAll(".kk-chip").forEach(b=>b.onclick=()=>{
    const c=b.dataset.code;
    kkFocus(c);
    kkSelect(c);
    const m=window.innerWidth>=900 ? document.querySelector(".kk-cols") : document.getElementById("kk-mapwrap"), nav=document.querySelector("nav");
    window.scrollTo({ top:Math.max(0, window.scrollY+m.getBoundingClientRect().top-(nav?nav.offsetHeight:0)-8), behavior:prefersReduced()?"auto":"smooth" });
  });

  if(KK.selected) kkSelect(KK.selected);
}

function kkSelect(code){
  const f=KK.byCode[code]; if(!f) return;
  KK.selected=code;
  const g=document.getElementById("kk-munis");
  g.querySelectorAll(".kk-muni.sel").forEach(p=>p.classList.remove("sel"));
  const p=g.querySelector(`.kk-muni[data-code="${code}"]`);
  if(p){ p.classList.add("sel"); g.appendChild(p); p.focus({preventScroll:true}); }
  const r=KK.rec[code]||{}, l=KK_BY_LV[r.lv||0];
  document.getElementById("kk-info").innerHTML=`
    <div class="kk-info-head">
      <span class="kk-info-name">${escHtml(f.name)}</span>
      <span class="kk-badge" style="--c:${l.color}">${l.tag}</span>
    </div>
    ${r.date?`<div class="kk-info-date">${escHtml(r.date)}</div>`:""}
    ${r.memo?`<div class="kk-info-memo">${escHtml(r.memo)}</div>`:""}`;
}

/* ---------- 初期化 ---------- */
loadShiori();
loadHistory();
loadCleaning();
loadKaji();
loadKeiken();
(function initRouting(){
  syncNavHeight();
  const st=parseHash();
  history.replaceState({page:st.page}, "", location.hash||"#shiori");
  applyPage(st.page);
})();