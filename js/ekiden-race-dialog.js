const app=document.querySelector('#app');

function showRace(section,card){
 const dialog=section.querySelector('.ekiden-race-dialog');
 const cards=[...section.querySelectorAll('[data-ekiden-stage]')];
 const index=cards.indexOf(card);
 if(index<0)return;

 const content=dialog.querySelector('.ekiden-dialog-content');
 const details=[...card.children].filter(node=>!node.hasAttribute('data-ekiden-open'));
 content.replaceChildren(...details.map(node=>node.cloneNode(true)));
 const title=content.querySelector('h3');
 title.id='ekiden-race-dialog-title';
 title.tabIndex=-1;
 dialog.dataset.ekidenIndex=index;
 for(const button of dialog.querySelectorAll('[data-ekiden-step]')){
   const step=Number(button.dataset.ekidenStep);
   const adjacent=cards[index+step];
   button.disabled=!adjacent;
   const label=adjacent?.querySelector('h3').textContent||'';
   const action=button.dataset.label??=button.textContent;
   button.textContent=adjacent?(step<0?`← ${label}`:`${label} →`):action;
 }
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
 title.focus({preventScroll:true});
}

app.addEventListener('click',event=>{
 const control=event.target.closest('[data-ekiden-open], [data-ekiden-step]');
 if(!control)return;
 const section=control.closest('.ekiden-intro');
 const card=control.hasAttribute('data-ekiden-open')
   ?control.closest('[data-ekiden-stage]')
   :section.querySelectorAll('[data-ekiden-stage]')[Number(control.closest('dialog').dataset.ekidenIndex)+Number(control.dataset.ekidenStep)];
 showRace(section,card);
});

function enable(){
 if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return;
 app.querySelectorAll('[data-ekiden-open]').forEach(button=>button.hidden=false);
}
new MutationObserver(enable).observe(app,{childList:true});
enable();
