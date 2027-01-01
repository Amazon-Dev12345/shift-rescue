const test=require('node:test');
const assert=require('node:assert/strict');
const {sampleRoster,sampleAvailability,team,overlap,parseCSV,serialize,solve,rosterCSV,message}=require('./app.js');

const roster='id,date,start,end,role,volunteer,extra\nDesk,2027-01-02,08:00,10:00,Radio,Alex,"Bring batteries, cable"\nTent,2027-01-02,09:00,11:00,Door,Blair,Keys';
const avail='volunteer,skills,date,start,end\nBlair,Radio|Door,2027-01-02,08:00,11:00\nCasey,Door,2027-01-02,09:00,11:00';
const options=(r=roster,a=avail)=>{
  const t=team(r,a);
  return solve(t,t.shifts.find(s=>s.id==='Desk'));
};
test('demo has swaps only for the sound desk',()=>{
  const t=team(sampleRoster,sampleAvailability);
  const gap=t.shifts.find(s=>s.id==='Sound desk');
  const {direct,swaps}=solve(t,gap);
  assert.equal(direct.length,0);
  assert.equal(swaps.length,3);
  assert.deepEqual(swaps[0].map(c=>c.volunteer),['Nina Patel','Zoe Lane']);
});
test('exactly one indirect plan covers both roles and needs two independent confirmations',()=>{
  const t=team(roster,avail);
  const {direct,swaps}=solve(t,t.shifts[0]);
  assert.equal(direct.length,0);
  assert.equal(swaps.length,1);
  const plan=swaps[0];
  assert.deepEqual(plan.map(c=>[c.person,c.duty.id]),[['blair','Desk'],['casey','Tent']]);
  assert.throws(()=>rosterCSV(t,plan,new Set(['blair'])));
  const csv=rosterCSV(t,plan,new Set(['casey','blair']));
  const [header,first,second]=parseCSV(csv);
  assert.equal(header.length,7);
  assert.equal(first[5],'Blair');
  assert.equal(first[6],'Bring batteries, cable');
  assert.equal(second[5],'Casey');
  assert.equal(t.table.rows[0][5],'Alex');
  assert.match(message(plan,0),/replace your Door/);
  assert.match(message(plan,1),/both volunteers/);
});
test('both people need the right skill and the whole time window on that date',()=>{
  for (const a of [avail.replace('Casey,Door','Casey,Kitchen'),avail.replace('Radio|',''),avail.replace('08:00','08:01'),avail.replace('09:00','09:01'),avail.replace('2027-01-02','2027-01-03'),avail.replace('Casey','Alex')]) {
    assert.equal(options(roster,a).swaps.length,0);
  }
  assert.equal(options(roster,avail.replace('Casey','Blair')).swaps.length,0);
});
test('rejects a busy helper and a would-be replacement with two conflicts',()=>{
  assert.equal(options(roster+'\nThird,2027-01-02,10:00,12:00,Door,Casey,x').swaps.length,0);
  assert.equal(options(roster+'\nThird,2027-01-02,08:00,09:00,Door,Blair,x').swaps.length,0);
});
test('adjacent shifts allow direct matches and duplicate availability rows do not duplicate proposals',()=>{
  const a=avail+'\nCASEY,radio,2027-01-02,08:00,10:00\nCasey,Radio,2027-01-02,08:00,11:00';
  const r=roster+'\nThird,2027-01-02,10:00,12:00,Door,Casey,x';
  assert.equal(options(r,a).direct.length,1);
  assert.equal(overlap({date:'1',start:'10:00',end:'11:00'},{date:'1',start:'11:00',end:'12:00'}),false);
});
test('backfills with identical times keep their original IDs',()=>{
  const r=roster+'\nOther,2027-01-02,09:00,11:00,Door,Drew,x';
  const a=avail+'\nDrew,Radio,2027-01-02,08:00,10:00';
  assert.deepEqual(options(r,a).swaps.map(s=>s[1].duty.id),['Tent','Other']);
});
test('invalid input fails with a field or row error',()=>{
  for(const r of [roster.replace('2027-01-02','2027-02-29'),roster.replace('08:00','10:00'),roster.replace('Desk','tent'),roster.replace('Alex','Blair'),roster.replace('id,','shift,')]) assert.throws(()=>team(r,avail),/Roster/);
  assert.throws(()=>team(roster,avail.replace('Radio','')),/Availability/);
  assert.throws(()=>parseCSV('"unclosed'),/closing quote/);
});
test('CSV supports pasted BOM, embedded quotes and line breaks and escapes formula-like cells',()=>{
  const cells=[['a','b'],['"P, J"','multi\nline']];
  assert.deepEqual(parseCSV('\uFEFF'+serialize(cells)),cells);
  assert.deepEqual(parseCSV(serialize([[' =2+2','@A','-x','+1']])),[["' =2+2","'@A","'-x","'+1"]]);
});
test('a protected volunteer handle stays busy after export and reimport',()=>{
  const rows=[['id','date','start','end','role','volunteer'],
    ['A','2027-01-02','09:00','10:00','Audio','@ash'],
    ['B','2027-01-02','09:00','10:00','Audio','Kim']];
  const data=team(serialize(rows),'volunteer,skills,date,start,end\n@ash,Audio,2027-01-02,09:00,10:00');
  assert.equal(solve(data,data.shifts[1]).direct.length,0);
});
