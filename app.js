'use strict';

const sampleRoster = `id,date,start,end,role,volunteer
Lobby,2027-05-15,08:00,10:00,Welcome,Mara Chen
Sound desk,2027-05-15,09:00,12:00,Audio,Sam Reed
Cafe,2027-05-15,09:00,11:00,Hospitality,Nina Patel
Check-in,2027-05-15,10:00,12:00,Welcome,Theo King
Stage,2027-05-15,12:00,14:00,Audio,Jon Bell
Lobby 2,2027-05-16,08:00,10:00,Welcome,Zoe Lane
Booth,2027-05-16,10:00,12:00,Hospitality,Iris Park`;
const sampleAvailability = `volunteer,skills,date,start,end
Mara Chen,Welcome,2027-05-15,08:00,11:00
Sam Reed,Audio,2027-05-15,08:00,15:00
Nina Patel,Hospitality|Audio,2027-05-15,09:00,12:00
Theo King,Welcome|Audio,2027-05-15,08:00,14:00
Jon Bell,Audio,2027-05-15,12:00,15:00
Zoe Lane,Hospitality|Welcome,2027-05-15,08:00,13:00
Iris Park,Hospitality,2027-05-15,09:00,12:00
Zoe Lane,Welcome,2027-05-16,08:00,12:00
Iris Park,Hospitality,2027-05-16,08:00,12:00
Theo King,Welcome,2027-05-16,08:00,14:00`;

// Keep handles such as @ash assigned to the same person after safe CSV export.
const unquoteKey = s=>s.trim().replace(/^'\s*(?=[=+@\-＝＋＠－])/u,'');
const key = s=>unquoteKey(s).replace(/\s+/g,' ').toLowerCase();
const byTime = (a,b)=>(a.date+a.start+a.end).localeCompare(b.date+b.start+b.end);
const overlap = (a,b)=>a.date===b.date && a.start<b.end && b.start<a.end;
const covers = (a,b)=>a.date===b.date && a.start<=b.start && a.end>=b.end;
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
function parseCSV(input) {
  if (input.length>2_000_000) throw Error('Use a CSV smaller than 2 MB.');
  const s=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const rows=[];
  let row=[], value='', quoted=false, closed=false;
  for (let i=0; i<=s.length; i++) {
    const ch=i===s.length?'\n':s[i];
    if (quoted) {
      if (ch!=='"') value+=ch;
      else if (s[i+1]==='"') {value+='"'; i++;}
      else {quoted=false; closed=true;}
    } else if (ch===',' || ch==='\n') {
      row.push(value);
      value='';
      closed=false;
      if (ch==='\n') {
        if (row.some(v=>v.trim())) rows.push(row);
        row=[];
      }
    } else if (closed) throw Error('Unexpected text after a closing quote.');
    else if (ch==='"') {
      if (value) throw Error('Start a quoted field with its opening quote.');
      quoted=true;
    } else value+=ch;
  }
  if (quoted) throw Error('A quoted field has no closing quote.');
  return rows;
}
function serialize(rows) {
  return rows.map(row=>row.map(cell=>{
    // Quoting alone is insufficient to stop spreadsheet formula evaluation.
    const safe=/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(cell) ? "'"+cell : cell;
    return '"'+safe.replace(/"/g,'""')+'"';
  }).join(',')).join('\r\n')+'\r\n';
}
function readTable(text,type,columns) {
  let parsed;
  try { parsed=parseCSV(text); } catch (e) {throw Error(type+' · '+e.message);}
  const [header=[],...rows]=parsed;
  const keys=header.map(key);
  for (const col of columns) {
    if (!keys.includes(col)) throw Error(type+' needs the column “'+col+'”. Check the comma-separated headings.');
  }
  if (keys.includes('') || keys.length!==new Set(keys).size) throw Error(type+' needs unique, nonempty headings.');
  if (!rows.length || rows.length>3000) throw Error(type+' needs between 1 and 3000 data rows.');
  const data=rows.map((row,index)=>{
    const prefix=type+' row '+(index+2)+' · ';
    if (row.length!==header.length) throw Error(prefix+'Expected '+header.length+' columns. Put commas within double quotes.');
    const obj={index};
    for (const col of columns) {
      const field=unquoteKey(row[keys.indexOf(col)]);
      if (!field || field.length>180 || /[\u0000-\u001f]/.test(field)) throw Error(prefix+'Check “'+col+'”. Use 1–180 characters on one line.');
      obj[col]=field;
    }
    const {date,start,end}=obj;
    const d=new Date(date+'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(d) || d.toISOString().slice(0,10)!==date) {
      throw Error(prefix+'Use a valid YYYY-MM-DD date.');
    }
    if (!clock.test(start) || !(clock.test(end)||end==='24:00') || start>=end) {
      throw Error(prefix+'Use HH:MM times with the end later on the same day.');
    }
    obj.person=key(obj.volunteer);
    if (obj.skills) {
      obj.skills=obj.skills.split('|').map(key);
      if (obj.skills.includes('')) throw Error(prefix+'Remove empty skills between separators.');
    }
    return obj;
  });
  return {header,keys,rows,data};
}

function group(list) {
  const people=new Map();
  for (const item of list) {
    if (!people.has(item.person)) people.set(item.person,[]);
    people.get(item.person).push(item);
  }
  return people;
}
function team(roster,availability) {
  const table=readTable(roster,'Roster',['id','date','start','end','role','volunteer']);
  const available=readTable(availability,'Availability',['volunteer','skills','date','start','end']);
  const ids=new Set();
  for (const duty of table.data) {
    if (ids.has(key(duty.id))) throw Error('Roster · Duplicate shift ID “'+duty.id+'”.');
    ids.add(key(duty.id));
  }
  const shifts=table.data.slice().sort(byTime);
  const assigned=group(shifts), windows=group(available.data);
  if (windows.size>300) throw Error('Use at most 300 volunteers in Availability.');
  for (const duties of assigned.values()) {
    for (let i=1;i<duties.length;i++) {
      if (overlap(duties[i],duties[i-1])) throw Error('Roster · '+duties[i].volunteer+' has overlapping assignments '+duties[i-1].id+' and '+duties[i].id+'.');
    }
  }
  return {table,shifts,assigned,windows};
}
function solve(team,gap) {
  const direct=[], swaps=[], reasons=[];
  const conflicts=(person,duty)=>(team.assigned.get(person)||[]).filter(job=>overlap(job,duty));
  const qualified=(windows,duty)=>windows.some(w=>w.skills.includes(key(duty.role)) && covers(w,duty));
  // Every conflicting duty falls on the gap date. Cache by time and skill.
  const helpers=new Map();
  function findHelpers(duty) {
    const id=[duty.start,duty.end,key(duty.role)].join('/');
    if (!helpers.has(id)) {
      const options=[];
      for (const [person,windows] of team.windows) {
        if (person!==gap.person && qualified(windows,duty) && !conflicts(person,duty).length) {
          options.push({duty,volunteer:windows[0].volunteer,person});
        }
      }
      helpers.set(id,options);
    }
    return helpers.get(id);
  }
  for (const [person,windows] of team.windows) {
    if (person===gap.person) continue;
    const name=windows[0].volunteer;
    const skills=windows.filter(w=>w.skills.includes(key(gap.role)));
    let reason;
    if (!skills.length) reason='No '+gap.role+' skill listed.';
    else if (!qualified(windows,gap)) reason='No full time window with the required skill.';
    else {
      const busy=conflicts(person,gap);
      const first={duty:gap,volunteer:name,person};
      if (!busy.length) {
        direct.push([first]);
        reason='Available for direct coverage.';
      } else if (busy.length>1) reason='More than one conflicting assignment.';
      else {
        const options=findHelpers(busy[0]);
        for (const next of options) {
          // Multiple duties can have identical time and role. Keep the specific shift ID.
          if (person!==next.person) swaps.push([first,{...next,duty:busy[0]}]);
        }
        reason='Assigned to '+busy[0].id+'. '+(options.length?'Backfill available.':'No qualified backfill.');
      }
    }
    reasons.push(name+' — '+reason);
  }
  return {direct,swaps,reasons};
}
function rosterCSV(team,plan,confirmed) {
  if (!plan?.length || !plan.every(change=>confirmed.has(change.person))) throw Error('Confirm every volunteer first.');
  const {header,rows,keys}=team.table;
  const updated=rows.map(row=>row.slice());
  for (const change of plan) updated[change.duty.index][keys.indexOf('volunteer')]=change.volunteer;
  return serialize([header,...updated]);
}
const time=s=>s.start+'–'+s.end;
const date=s=>new Date(s.date+'T00:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const info=s=>s.role+' ('+s.id+'), '+date(s)+', '+time(s);
function message(plan,index) {
  const {volunteer,duty}=plan[index];
  let msg='Hi '+volunteer+', could you cover '+info(duty)+'? ';
  if (plan.length===2) {
    if (index===0) msg+='This would replace your '+info(plan[1].duty)+' shift. ';
    msg+='The change depends on both volunteers agreeing. ';
  }
  return msg+'Please confirm whether you can make it. I’ll follow up when coverage is settled. Thank you!';
}

if (typeof module!=='undefined' && module.exports) {
  module.exports={sampleRoster,sampleAvailability,team,overlap,parseCSV,serialize,solve,rosterCSV,message};
} else {
  start();
}

function start() {
  const $=id=>document.getElementById(id);
  const el=(tag,text='',cls='')=>{
    const node=document.createElement(tag);
    node.textContent=text;
    node.className=cls;
    return node;
  };
  let crew,gap,plans,plan;
  const confirmed=new Set();
  function save(name,text) {
    const link=el('a');
    link.href=URL.createObjectURL(new Blob([text],{type:name.endsWith('csv')?'text/csv;charset=utf-8':'text/plain;charset=utf-8'}));
    link.download=name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  }
  function showRoster() {
    const fragment=document.createDocumentFragment();
    let day='';
    const query=key($('filter').value);
    const shifts=crew.shifts.filter(s=>key([s.role,s.date,date(s),s.volunteer,s.id].join(' ')).includes(query));
    for (const shift of shifts) {
      if (day!==shift.date) {
        fragment.append(el('div',date(shift),'date'));
        day=shift.date;
      }
      const item=el('button','','shift');
      item.setAttribute('aria-pressed',String(shift===gap));
      item.setAttribute('aria-label',shift.volunteer+', '+info(shift)+(shift===gap?', canceled':''));
      item.append(el('strong',shift.role),el('time',time(shift)),el('span',shift.volunteer+' · '+shift.id));
      if (shift===gap) item.append(el('em','Canceled'));
      item.onclick=()=>{
        if (shift===gap) return;
        select(shift);
        $('shifts').querySelector('[aria-pressed=true]').focus({preventScroll:true});
      };
      fragment.append(item);
    }
    if (!shifts.length) fragment.append(el('p','No shifts match. Try another search.','date'));
    $('shifts').replaceChildren(fragment);
  }
  function select(shift) {
    gap=shift;
    showRoster();
    const {direct,swaps,reasons}=solve(crew,gap);
    $('gap').replaceChildren(el('div',gap.volunteer+' canceled · '+info(gap)));
    plans=[...direct,...swaps];
    const count=direct.length+' direct '+(direct.length===1?'match':'matches')+' · '+swaps.length+' two-person '+(swaps.length===1?'swap':'swaps');
    $('summary').textContent=count+(plans.length?'':' · No qualified plan found. Check availability or ask for help outside this list.');
    $('choice').hidden=!plans.length;
    $('reason').open=!plans.length;
    const ul=el('ul');
    for (const reason of reasons) ul.append(el('li',reason));
    $('explain').replaceChildren(el('p','Each volunteer needs the listed skill, a single availability window covering the full shift, and no overlapping work after the change. A swap can release one shift for a second person. The person who canceled is excluded. Only people in the availability file are considered.'),ul);
    const choices=document.createDocumentFragment();
    plans.forEach((p,i)=>{
      const label=p.length===1?'Direct · '+p[0].volunteer:'Swap · '+p.map(change=>change.volunteer).join(' + ');
      choices.append(new Option(label,String(i)));
    });
    $('options').replaceChildren(choices);
    choosePlan();
  }
  function refresh() {
    $('progress').textContent=confirmed.size+' of '+(plan?.length||0)+' confirmed';
    $('export').disabled=!plan || confirmed.size!==plan.length;
  }
  function choosePlan() {
    confirmed.clear();
    plan=plans[$('options').selectedIndex];
    refresh();
    $('confirm').replaceChildren();
    $('changes').replaceChildren();
    if (!plan) return;
    for (const [i,change] of plan.entries()) {
      const row=el('div','','planRow');
      const {duty,volunteer,person}=change;
      const initials=volunteer.split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase();
      const avatar=el('span',initials,'initials');
      avatar.setAttribute('aria-hidden','true');
      const description=el('div');
      description.append(el('strong',volunteer+' → '+duty.role));
      const note=i===0&&plan.length>1?'Moves from '+plan[1].duty.id+' to '+duty.id:'Covers '+duty.id+' for '+duty.volunteer;
      description.append(el('p',note));
      const slot=el('time',date(duty));
      slot.prepend(el('b',time(duty)));
      row.append(avatar,description,slot);
      $('changes').append(row);
      const label=el('label'), box=el('input');
      box.type='checkbox';
      box.autocomplete='off';
      box.onchange=()=>{
        if (box.checked) confirmed.add(person);
        else confirmed.delete(person);
        refresh();
      };
      label.append(box,volunteer+' agreed');
      $('confirm').append(label);
    }
  }
  function load(roster,availability,sample=false) {
    crew=team(roster,availability);
    $('source').textContent=(sample?'Sample team':'Imported team')+' · '+crew.windows.size+' volunteers';
    $('count').textContent=crew.shifts.length+' shifts';
    $('filter').value='';
    $('roster').value=roster;
    $('availability').value=availability;
    $('shifts').scrollTop=0;
    select(sample ? crew.shifts.find(s=>s.id==='Sound desk') : crew.shifts[0]);
    $('loader').close();
  }
  $('filter').oninput=showRoster;
  $('options').onchange=choosePlan;
  $('export').onclick=()=>save('roster-updated.csv',rosterCSV(crew,plan,confirmed));
  $('import').onclick=()=>{
    $('problem').textContent='';
    $('loader').showModal();
  };
  $('restore').onclick=()=>load(sampleRoster,sampleAvailability,true);
  $('load').onclick=()=>{
    try { load($('roster').value,$('availability').value); }
    catch (e) {$('problem').textContent=e.message;}
  };
  for (const type of ['roster','availability']) {
    const file=$(type+'-file');
    $(type+'-sample').onclick=()=>save(type+'.csv',type==='roster'?sampleRoster:sampleAvailability);
    file.onchange=async()=>{
      if (!file.files.length) return;
      $('load').disabled=true;
      try {
        if (file.files[0].size>2_000_000) throw Error('Use files smaller than 2 MB.');
        $(type).value=await file.files[0].text();
        $('problem').textContent='';
      } catch (e) {
        $(type).value='';
        $('problem').textContent='Unable to read '+type+'. '+e.message;
      } finally {
        file.value='';
        $('load').disabled=false;
      }
    };
  }
  for (const close of document.querySelectorAll('.close')) close.onclick=()=>close.closest('dialog').close();
  $('drafts').onclick=()=>{
    $('messages').replaceChildren();
    $('notice').textContent='';
    plan.forEach((change,i)=>{
      const id='draft-'+i;
      const row=el('div','','row');
      const label=el('label','To '+change.volunteer);
      label.htmlFor=id;
      const copy=el('button','Copy','link'), draft=el('textarea');
      draft.id=id;
      draft.value=message(plan,i);
      copy.onclick=async()=>{
        try {
          await navigator.clipboard.writeText(draft.value);
          $('notice').textContent='Copied the request for '+change.volunteer+'.';
        } catch {
          draft.focus(); draft.select();
          $('notice').textContent='Text selected. Use your keyboard or device to copy it.';
        }
      };
      row.append(label,copy);
      $('messages').append(row,draft);
    });
    $('mail').showModal();
  };
  $('download-notes').onclick=()=>save('outreach.txt',Array.from($('messages').querySelectorAll('textarea'),t=>t.value).join('\n\n'));
  load(sampleRoster,sampleAvailability,true);
}
