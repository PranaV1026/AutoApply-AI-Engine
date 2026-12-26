'use strict';
function fill(details) {
  if(location.protocol!=='https:' || !['boards.greenhouse.io','job-boards.greenhouse.io','jobs.lever.co'].includes(location.hostname)) return -1;
  const parts=(details.name||'').trim().split(/\s+/);
  const values={name:details.name,fullname:details.name,firstname:parts[0],lastname:parts.slice(1).join(' '),
    phone:details.phone,email:details.email,linkedin:details.linkedin,linkedinprofile:details.linkedin,github:details.github,portfolio:details.portfolio};
  let count=0;
  for(const field of document.querySelectorAll('input')){
    if(!['text','email','tel','url'].includes(field.type)||field.value||field.disabled||field.readOnly||!field.getClientRects().length||getComputedStyle(field).visibility!=='visible')continue;
    const keys=[field.name,field.id,field.labels?.[0]?.textContent].map(v=>(v||'').toLowerCase().replace(/[^a-z]/g,''));
    const value=keys.map(k=>Object.hasOwn(values,k)?values[k]:null).find(Boolean);
    if(typeof value!=='string'||value.length>300) continue;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,value);
    field.dispatchEvent(new Event('input',{bubbles:true}));
    field.dispatchEvent(new Event('change',{bubbles:true}));
    count++;
  }
  return count;
}
document.querySelector('button').onclick=async()=>{
  const status=document.querySelector('[role=status]');
  try{
    const field=document.querySelector('textarea');
    const data=JSON.parse(field.value);
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const [out]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:fill,args:[data]});
    if(out.result<0) status.textContent='Open a supported Greenhouse or Lever application first.';
    else {field.value='';status.textContent=out.result+' fields filled. Check the form before submitting.';}
  }catch{status.textContent='Check your pasted details and the current page.';}
};
