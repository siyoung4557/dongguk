const $ = selector => document.querySelector(selector);
const sectionIds = ['home', 'artists', 'people', 'journal'];
const venueIds = ['visit-gyeongju', 'visit-seoul'];
const home = $('#homeView'), details = $('#details'), rail = $('#rail');
const pad = n => String(n).padStart(2, '0');
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, character =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[character]);
const profilePath = artistIndex => '#artist/' + pad(artistIndex + 1);
const workPath = (artistIndex, workIndex) => '#work/' + pad(artistIndex + 1) + '/' + (workIndex + 1);

function image(src, className, label, lazy = false, dimensions) {
  const size=dimensions ? ` width="${dimensions[0]}" height="${dimensions[1]}"` : '';
  return src ? `<img class="${className}" src="${escapeText(src)}" alt="${escapeText(label)}"${size}${lazy ? ' loading="lazy"' : ''}>` : '';
}
function cover(work) {
  return work.src || work.images?.[0];
}
function thumbnail(work) {
  return work.thumb || cover(work);
}
function cardAddress(artist) {
  try {
    const url = new URL(artist.cardUrl);
    return ['http:', 'https:'].includes(url.protocol) ? escapeText(url.href) : '';
  } catch {
    return '';
  }
}
function cardLink(artist) {
  const url = cardAddress(artist);
  if (!url) return '';
  return `<a class="cardlink" href="${url}" target="_blank" rel="noopener" aria-label="${escapeText(artist.name)} 디지털 명함 보기 (새 창)">디지털 명함 보기</a>`;
}
function profileCard(artist) {
  const url = cardAddress(artist);
  const name = escapeText(artist.name);
  const label = name + ' 작가 명함 ' + (url ? '보기 (새 창)' : '미등록');
  const actionText = '<span class="profile-action-text">작가 명함 보기</span>';
  const action = url
    ? `<a class="profile-card-action" href="${url}" target="_blank" rel="noopener" aria-label="${label}">${actionText}</a>`
    : `<span class="profile-card-action" role="link" aria-disabled="true" aria-label="${label}">${actionText}</span>`;
  return `<div class="profile-card${url ? '' : ' unavailable'}">
    <div class="profile-identity">${image(artist.portraitThumb || artist.portrait, 'avatar', '')}
      <div><h1 class="detailtitle">${name}</h1>
      ${artist.motto ? `<div class="profile-motto"><p>${escapeText(artist.motto)}</p></div>` : ''}</div>
    </div>${action}</div>`;
}
function workInfo(work) {
  const fields = [['제작 연도', work.year], ['규격', work.size], ['재료', work.material]];
  const items = fields.filter(([,value]) => value).map(([label,value]) =>
    `<dt>${label}</dt><dd>${escapeText(value)}</dd>`).join('');
  const teamName = Array.isArray(work.team) ? work.team.join(' · ') : work.team;
  const team = typeof teamName === 'string' ? '팀 ' + teamName : teamName ? '공동작품' : '';
  const attribution = [team, work.credit].filter(Boolean).map(escapeText);
  const credit = attribution.length ? `<p class="work-credit">${attribution.join('<br>')}</p>` : '';
  return credit + (items ? `<dl class="work-meta">${items}</dl>` : '');
}
function artistCard(artist, artistIndex) {
  const first = artist.works[0];
  const thumb = first && thumbnail(first);
  return `<a class="card" href="${profilePath(artistIndex)}" aria-label="${escapeText(artist.name)} 작가 프로필 보기">
    ${thumb ? `<div class="artframe" style="--focal:${escapeText(first.cardFocus || '50% 50%')}">${image(thumb, 'thumb', first.title, true)}</div>` : ''}
    <div class="cardtext">${image(artist.portraitThumb || artist.portrait, 'avatar', '', true)}<div class="cardbio">
    <strong>${escapeText(artist.name)}</strong>${artist.motto ? `<span class="card-motto">${escapeText(artist.motto)}</span>` : ''}
    </div></div></a>`;
}
$('#cards').innerHTML = ARTISTS.map(artistCard).join('');

const seenWorks = new Set();
const railItems = [];
ARTISTS.forEach((artist, artistIndex) => {
  artist.works.forEach((work, workIndex) => {
    const src = thumbnail(work);
    const key = work.sharedId || cover(work) || src;
    if (!src || seenWorks.has(key)) return;
    seenWorks.add(key);
    railItems.push({ artistIndex, workIndex, work, src, creator: work.credit || work.team || artist.name });
  });
});
const titleOrder = new Intl.Collator('ko', {numeric:true, sensitivity:'base'});
railItems.sort((a,b) => titleOrder.compare(a.work.title,b.work.title));
function tile({ artistIndex, workIndex, work, src, creator }, duplicate) {
  const description = duplicate ? 'aria-hidden="true" tabindex="-1"' :
    `aria-label="${escapeText(creator)} · ${escapeText(work.title)} 크게 보기"`;
  return `<a href="${workPath(artistIndex, workIndex)}" ${description} style="--focal:${escapeText(work.railFocus || '50% 50%')}">${image(src, '', duplicate ? '' : work.title, true)}</a>`;
}
rail.innerHTML = railItems.map(entry => tile(entry, false)).join('') +
  (railItems.length > 1 ? railItems.map(entry => tile(entry, true)).join('') : '');
rail.parentElement.hidden = railItems.length === 0;

const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let visible=false, hovering=false, touching=false, resumeAfter=0;
let lastFrame=0, remainder=0;

function tick(time){
  const elapsed=lastFrame ? Math.min(time-lastFrame,64) : 0;
  lastFrame=time;
  if(railItems.length>1 && visible && !home.hidden && !document.hidden && !reducedMotion.matches &&
     !hovering && !touching && !rail.contains(document.activeElement) && time>=resumeAfter){
    const period=rail.children[railItems.length].offsetLeft-rail.children[0].offsetLeft;
    remainder+=elapsed*0.024;
    const pixels=Math.floor(remainder);
    if(period && pixels){
      rail.scrollLeft=(rail.scrollLeft+pixels)%period;
      remainder-=pixels;
    }
  }
  requestAnimationFrame(tick);
}
new IntersectionObserver(entries=>{visible=entries[0].isIntersecting}).observe(rail);
rail.addEventListener('pointerenter',event=>{hovering=event.pointerType==='mouse'});
rail.addEventListener('pointerleave',()=>{hovering=false});
rail.addEventListener('touchstart',()=>{touching=true},{passive:true});
function finishTouch(){
  touching=false;
  resumeAfter=performance.now()+1500;
}
rail.addEventListener('touchend',finishTouch,{passive:true});
rail.addEventListener('touchcancel',finishTouch,{passive:true});
rail.addEventListener('wheel',()=>{resumeAfter=performance.now()+1500},{passive:true});
requestAnimationFrame(tick);
function viewArtwork(markup, title, className) {
  if(!markup)return '';
  return `<button type="button" class="view-art ${className}" aria-haspopup="dialog" aria-label="${escapeText(title)} 전체 보기">
    ${markup}<span class="expand-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"><path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/></svg></span></button>`;
}
function detailArtist(artist, artistIndex) {
  const works = artist.works.map((work, workIndex) => {
    const link = workPath(artistIndex, workIndex);
    const title = escapeText(work.title);
    const thumb = image(cover(work), '', work.title, workIndex > 0, work.dimensions);
    return `<article>${viewArtwork(thumb, work.title, 'piece')}
      <h2><a href="${link}">${title}</a></h2>${workInfo(work)}${work.summary ? `<p class="work-summary">${escapeText(work.summary)}</p>` : ''}</article>`;
  }).join('');
  return `<div class="detail artist-detail"><aside class="profile-sidebar">
    <a class="back" href="#artists">참여 작가·작품으로</a>
    ${profileCard(artist)}${artist.bio ? `<p class="artist-bio">${escapeText(artist.bio)}</p>` : ''}</aside>
    <div class="works-viewport"><section class="artist-works" tabindex="0" aria-label="${escapeText(artist.name)} 작가의 작품">${works}</section></div></div>`;
}
function detailWork(artist, work) {
  const pictures = [...new Set([work.src, ...(work.images || [])].filter(Boolean))];
  const title = escapeText(work.title);
  const main = viewArtwork(image(pictures[0], 'full main-plate', work.title, false, work.dimensions), work.title, 'main-view');
  const supplemental = pictures.slice(1).map((src,i) =>
    viewArtwork(image(src, 'full support-plate', work.title + ' · 추가 도판 ' + (i+1), true), work.title + ' · 추가 도판 ' + (i+1), 'extra-view')).join('');
  const contributors = work.sharedId ? ARTISTS.filter(person => person.works.some(item => item.sharedId === work.sharedId)) : [artist];
  const profiles = contributors.map(person => `<a class="artistlink" href="${profilePath(ARTISTS.indexOf(person))}" aria-label="${escapeText(person.name)} 작가 프로필 보기">
    ${image(person.portraitThumb || person.portrait, 'avatar', '')}<span>${escapeText(person.name)}</span></a>`).join('');
  return `<div class="detail workdetail"><a class="back" href="#artists">참여 작가·작품으로</a>
    <h1 class="detailtitle">${title}</h1>
    <figure class="work-plate">${main}<figcaption class="work-artists${contributors.length > 1 ? ' multiple' : ''}">${profiles}</figcaption></figure>
    <div class="work-caption">${workInfo(work)}
    ${work.body ? `<p class="detailCopy">${escapeText(work.body)}</p>` : ''}
    ${supplemental}${contributors.map(cardLink).join('')}</div></div>`;
}
let current='',positions=new Map;
const panePositions = new Map();
const splitProfile = matchMedia('(min-width: 900px) and (min-height: 380px)');
function currentSection(){let pos=window.scrollY+Math.min(window.innerHeight*.33,220);let id='home';for(let key of sectionIds){const el=document.getElementById(key);if(el.getBoundingClientRect().top+window.scrollY<=pos)id=key}if(window.scrollY>0&&Math.ceil(window.innerHeight+window.scrollY)>=document.documentElement.scrollHeight-1)id='journal';return id}
function active(key){document.querySelectorAll('nav a').forEach(a=>{let on=a.hash==='#'+key;a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')})}
history.scrollRestoration='manual';
let restoring=false;addEventListener('scroll',()=>{if(!restoring&&current)positions.set(current,scrollY);if(!home.hidden)active(currentSection())},{passive:true});
function route(back=false){
  const previous=current;
  const previousPane=details.querySelector('.artist-works');
  if(previousPane && splitProfile.matches) panePositions.set(previous, previousPane.scrollTop);
  let k=location.hash.slice(1)||'home';
  const m=k.match(/^(artist|work)\/(\d{2})(?:\/([1-9]\d*))?$/);
  const artistIndex=m ? Number(m[2])-1 : -1;
  const artist=ARTISTS[artistIndex];
  const work=m?.[3] && artist?.works[Number(m[3])-1];
  const d=!!(artist && (m[1]==='artist' ? !m[3] : work));
  const venue=venueIds.includes(k);
  if(!d&&!venue&&!sectionIds.includes(k))k='home';
  restoring=true;
  current=k;
  document.body.classList.toggle('artist-view',d && !work);
  home.hidden=d;
  details.hidden=!d;
  if(d){
    details.innerHTML=work ? detailWork(artist, work) : detailArtist(artist, artistIndex);
    document.title=(work ? work.title : artist.name)+' · 緣起';
    active('artists');
  }else{
    details.replaceChildren();
    document.title='緣起 · 동국대학교 제45회 불교미술전공 졸업작품전';
    active(venue?'home':k);
  }
  requestAnimationFrame(()=>{
    if(current!==k)return;
    if(back&&positions.has(k))scrollTo(0,positions.get(k));
    else if(!d&&k!=='home')document.getElementById(k).scrollIntoView();
    else scrollTo(0,0);
    restoring=false;
    const pane=details.querySelector('.artist-works');
    if(pane && splitProfile.matches){
      pane.scrollTop=back ? (panePositions.get(k) || 0) : 0;
      const returningPiece=back && previous.startsWith('work/') ? pane.querySelector('a[href="#'+previous+'"]') : null;
      (returningPiece || pane).focus({preventScroll:true});
    }else if(d){
      const h=details.querySelector('h1');
      h.tabIndex=-1;
      h.focus({preventScroll:true});
    }else if(venue){
      document.getElementById(k).focus({preventScroll:true});
    }else if(back&&k==='home'&&venueIds.includes(previous)){
      document.querySelector('.ex-dates a[href="#'+previous+'"]').focus({preventScroll:true});
    }
  });
}
// A deep link focuses the artwork list for immediate keyboard scrolling.
document.addEventListener('keydown',()=>document.documentElement.classList.add('keyboard-navigation'));
document.addEventListener('pointerdown',()=>document.documentElement.classList.remove('keyboard-navigation'));
document.addEventListener('click',event=>{
  const link=event.target.closest('a[href^="#"]');
  if(!link || link.classList.contains('skip') || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button!==0)return;
  event.preventDefault();
  positions.set(current,scrollY);
  if(!home.hidden && link.closest('#artists'))positions.set('artists',scrollY);
  const returning=link.classList.contains('back') || (link.classList.contains('artistlink') && current.startsWith('work/'));
  if(link.hash!==location.hash)history.pushState(null,'',link.hash);
  route(returning);
});
addEventListener('popstate',()=>{
  if((location.hash.slice(1)||'home')===current && artworkViewer.syncHistory())return;
  artworkViewer.dismiss(false);
  route(true);
  artworkViewer.syncHistory();
});
route();
artworkViewer.syncHistory();

function updateExhibitionStatus(now=new Date()){
  const today=new Date(now.getTime()+9*60*60*1000).toISOString().slice(0,10);
  const stops=Array.from(document.querySelectorAll('.show-stop'));
  const featured=stops.find(stop=>today<=stop.dataset.end);
  for(const stop of stops){
    stop.classList.toggle('featured',stop===featured);
    stop.querySelector('.show-status').textContent=today>stop.dataset.end?'전시 종료':
      today>=stop.dataset.start?'전시 중':stop===featured?'다가오는 전시':'';
  }
}
updateExhibitionStatus();
setInterval(updateExhibitionStatus,60000);
