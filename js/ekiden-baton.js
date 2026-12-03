const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const app=document.querySelector('#app');
const cdn='https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/';
let libraries;
let activeSection;
let cleanup;

function loadScript(file){
 return new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src=cdn+file;
   script.onload=resolve;
   script.onerror=reject;
   document.head.append(script);
 });
}

function animate(section,{gsap,ScrollTrigger}){
 const cards=[...section.querySelectorAll('.ekiden-season > li, .results-mini > .result-card')];
 const next=section.querySelector('#home-next-meet')||section.nextElementSibling;
 if(cards.length!==3||!next)return;

 const baton=document.createElement('span');
 baton.className='ekiden-baton';
 baton.setAttribute('aria-hidden','true');
 baton.innerHTML='<svg viewBox="0 0 48 12" focusable="false"><rect x="1" y="1" width="46" height="10" rx="5" fill="#971849"/><path d="M9 2v8m30-8v8" stroke="#ffd7e5" stroke-width="2"/><path d="M14 4h20" stroke="#f299ba" stroke-width="1.5" stroke-linecap="round"/></svg>';
 section.classList.add('ekiden-baton-track');
 section.prepend(baton);

 let timeline;
 function layout(){
   timeline?.scrollTrigger?.kill();
   timeline?.kill();
   const bounds=section.getBoundingClientRect();
   const [first,second,third]=cards.map(card=>card.getBoundingClientRect());
   const stacked=second.top>first.top+1;
   const sideGap=stacked?8:16;
   const left=first.left-bounds.left-sideGap;
   const right=third.right-bounds.left+sideGap;
   const topLane=first.top-bounds.top-9;
   const startY=parseFloat(getComputedStyle(section).paddingTop)/2;
   const cardY=card=>card.top-bounds.top+Math.min(56,card.height/4);
   const secondLeft=stacked?left:(first.right+second.left)/2-bounds.left;

   gsap.set(baton,{x:bounds.width/2,y:startY,xPercent:-50,yPercent:-50,scale:1,rotation:0,autoAlpha:0});
   const sequence=gsap.timeline({defaults:{ease:'none'}});
   sequence.to(baton,{autoAlpha:1,duration:.045})
     .to(baton,{x:left,scale:.6,duration:.14})
     .to(baton,{rotation:-90,duration:.045})
     .to(baton,{y:cardY(first),duration:.13});

   if(stacked){
     const crossing=(second.bottom+third.top)/2-bounds.top;
     // Turn horizontal in the outer gutter before crossing the narrow row gap.
     sequence.to(baton,{y:cardY(second),duration:.24})
       .to(baton,{y:crossing,duration:.23})
       .to(baton,{rotation:0,duration:.035})
       .to(baton,{x:right,duration:.10})
       .to(baton,{rotation:-90,duration:.035});
   }else{
     // Shorten the vertical icon while it passes through the header-to-card gap.
     sequence.to(baton,{scaleX:.32,duration:.025})
       .to(baton,{y:topLane,duration:.07})
       .to(baton,{x:secondLeft,duration:.09})
       .to(baton,{y:cardY(second),duration:.08})
       .to(baton,{scaleX:.6,duration:.04})
       .to(baton,{scaleX:.32,duration:.025})
       .to(baton,{y:topLane,duration:.07})
       .to(baton,{x:right,duration:.12});
   }
   sequence.to(baton,{y:cardY(third),rotation:-75,scaleX:.6,duration:.12})
     .to(baton,{y:third.bottom-bounds.top-12,autoAlpha:0,duration:stacked ? .23 : .16});

   timeline=sequence;
   ScrollTrigger.create({animation:sequence,trigger:section,start:'top 85%',endTrigger:next,
     end:'top 55%',scrub:stacked ? .85 : .35});
 }
 const observer=new ResizeObserver(layout);
 observer.observe(section);
 for(const card of cards)observer.observe(card);
 return ()=>{
   observer.disconnect();
   timeline?.scrollTrigger?.kill();
   timeline?.kill();
   baton.remove();
   section.classList.remove('ekiden-baton-track');
 };
}

async function syncBaton(){
 const section=reducedMotion.matches?null:(app.querySelector('.ekiden-intro')||app.querySelector('[aria-labelledby="latest-heading"]'));
 if(section===activeSection)return;
 cleanup?.();
 cleanup=undefined;
 activeSection=section;
 if(!section)return;

 try{
   libraries??=loadScript('gsap.min.js').then(()=>loadScript('ScrollTrigger.min.js')).then(()=>{
     const {gsap,ScrollTrigger}=window;
     gsap.registerPlugin(ScrollTrigger);
     return {gsap,ScrollTrigger};
   });
   const api=await libraries;
   if(activeSection===section&&section.isConnected)cleanup=animate(section,api);
 }catch{
   // The decorative element is optional. The page works without either CDN script.
 }
}

new MutationObserver(syncBaton).observe(app,{childList:true});
reducedMotion.addEventListener('change',syncBaton);
syncBaton();
