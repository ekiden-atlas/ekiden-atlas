const app=document.querySelector('#app');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const cdn='https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/';
let libraries;
let current;
let dispose;

function loadScript(file){
 return new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src=cdn+file;
   script.onload=resolve;
   script.onerror=reject;
   document.head.append(script);
 });
}

function mount(section,{gsap,ScrollTrigger}){
 const cards=[...section.querySelectorAll('[data-ekiden-stage]')];
 const upcoming=app.querySelector('#schedule-heading');
 if(cards.length!==3||!upcoming)return;
 const heading=section.querySelector('#ekiden-intro-title');
 const header=document.querySelector('.topbar');
 const jumpBar=section.querySelector('.ekiden-stage-jump');
 const spacing=()=>header.getBoundingClientRect().bottom+16;
 const top=node=>node.getBoundingClientRect().top+scrollY;
 const reveal=()=>section.querySelectorAll('nav[hidden]').forEach(nav=>nav.hidden=false);
 const active=index=>{
   cards.forEach((card,i)=>card.toggleAttribute('data-ekiden-active',i===index));
   [...jumpBar.children].forEach((button,i)=>{
     if(i===index)button.setAttribute('aria-current','step');
     else button.removeAttribute('aria-current');
   });
 };
 const move=event=>{
   const button=event.target.closest('[data-ekiden-jump]');
   const card=button&&cards.find(item=>item.dataset.ekidenStage===button.dataset.ekidenJump);
   if(!card)return;
   card.querySelector('h3').focus({preventScroll:true});
   window.scrollTo({top:top(card)-spacing()+6,behavior:motion.matches?'instant':'smooth'});
 };
 reveal();
 section.addEventListener('click',move);

 const baton=document.createElement('span');
 baton.className='ekiden-intro-baton';
 baton.setAttribute('aria-hidden','true');
 baton.innerHTML='<svg viewBox="0 0 48 12" focusable="false"><rect x="1" y="1" width="46" height="10" rx="5" fill="#971849"/><path d="M9 2v8m30-8v8" stroke="#ffd7e5" stroke-width="2"/><path d="M14 4h20" stroke="#f299ba" stroke-width="1.5" stroke-linecap="round"/></svg>';
 if(gsap&&ScrollTrigger&&!motion.matches)section.prepend(baton);
 let timeline;
 let frame;
 function update(){
   const boundary=spacing()+2;
   let index=-1;
   if(upcoming.getBoundingClientRect().top>boundary){
     cards.forEach((card,i)=>{if(card.getBoundingClientRect().top<=boundary)index=i;});
   }
   active(index);
 }
 function onScroll(){
   if(frame)return;
   frame=requestAnimationFrame(()=>{frame=0;update();});
 }
 function layout(){
   timeline?.scrollTrigger?.kill();
   timeline?.kill();
   update();
   if(!baton.isConnected)return;

   const bounds=section.getBoundingClientRect();
   const [first,second,third]=cards.map(card=>card.getBoundingClientRect());
   const left=(first.left-bounds.left)/2;
   const right=(third.right+bounds.right)/2-bounds.left;
   const start=top(heading)-spacing()-120;
   const end=top(upcoming)-spacing();
   const at=card=>card.top+scrollY-spacing()-start;
   const cross=(second.bottom+third.top)/2-bounds.top;
   const anchor=card=>card.top-bounds.top+40;
   const startY=parseFloat(getComputedStyle(section).paddingTop)/2;
   const duration=end-start;
   if(duration<=0)return;

   gsap.set(baton,{x:bounds.width/2,y:startY,xPercent:-50,yPercent:-50,scale:1,rotation:0,autoAlpha:0});
   timeline=gsap.timeline({defaults:{ease:'none'}});
   const stops=[
     [0,{x:bounds.width/2,y:startY,scale:1,rotation:0,autoAlpha:0}],
     [Math.min(85,at(first)*.35),{autoAlpha:1}],
     [at(first)*.67,{x:left,scale:.6}],
     [at(first),{y:anchor(first)}],
     [at(second),{x:left,y:anchor(second),scale:.6}],
     [at(third)-52,{x:left,y:cross,rotation:0}],
     [at(third)-10,{x:right,y:cross,rotation:0}],
     [at(third)+35,{x:right,y:anchor(third),rotation:15}],
     [duration-100,{y:third.bottom-bounds.top-20,autoAlpha:1}],
     [duration,{autoAlpha:0}]
   ];
   for(let i=1;i<stops.length;i++){
     timeline.to(baton,{...stops[i][1],duration:stops[i][0]-stops[i-1][0]});
   }
   ScrollTrigger.create({trigger:section,animation:timeline,start:()=>start,end:()=>end,scrub:true});
 }
 const resize=new ResizeObserver(layout);
 resize.observe(section);
 cards.forEach(card=>resize.observe(card));
 window.addEventListener('scroll',onScroll,{passive:true});
 layout();
 return ()=>{
   window.removeEventListener('scroll',onScroll);
   section.removeEventListener('click',move);
   cancelAnimationFrame(frame);
   resize.disconnect();
   timeline?.scrollTrigger?.kill();
   timeline?.kill();
   baton.remove();
 };
}

async function sync(){
 const section=app.querySelector('.ekiden-intro');
 if(section===current)return;
 dispose?.();
 dispose=undefined;
 current=section;
 if(!section)return;
 dispose=mount(section,{});
 if(motion.matches)return;
 try{
   libraries??=loadScript('gsap.min.js').then(()=>loadScript('ScrollTrigger.min.js')).then(()=>{
     const {gsap,ScrollTrigger}=window;
     gsap.registerPlugin(ScrollTrigger);
     return {gsap,ScrollTrigger};
   }).catch(()=>({}));
   const api=await libraries;
   if(current===section&&section.isConnected&&api.gsap){
     dispose?.();
     dispose=mount(section,api);
   }
 }catch{
   // The intro content and archive links are independent of the enhancement.
 }
}

new MutationObserver(sync).observe(app,{childList:true});
motion.addEventListener('change',()=>{current=null;sync();});
sync();
