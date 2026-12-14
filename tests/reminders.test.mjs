import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../www/reminders.js',import.meta.url),'utf8');

function startReminders(events=[],hidden=false) {
  const context = vm.createContext({
    state:{events,settings:{hideReminderDetails:hidden}},
    plannerDateValid:value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value),
    routineTime:value=>typeof value==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value),
    routineDate:date=>[date.getFullYear(),date.getMonth()+1,date.getDate()].map(value=>String(value).padStart(2,'0')).join('-'),
  });
  vm.runInContext(source,context);
  return script => vm.runInContext(script,context);
}

test('calendar reminders honor the event day, lead time and weekly recurrence',()=>{
  const run = startReminders([
    {id:'visit',title:'Приём',date:'2026-12-15',time:'09:00',repeat:'weekly',lead:30},
    {id:'silent',title:'Без уведомления',date:'2026-12-14',time:'20:00',lead:-1},
    {id:'all-day',title:'Весь день',date:'2026-12-14',time:'',lead:0},
  ]);
  assert.equal(run(`calendarReminderNotes(new Date(2026,11,14,12)).map(note=>
    [note.extra.calendarDate,note.schedule.at.getHours()+':'+note.schedule.at.getMinutes()].join(' ')).join('|')`),
  '2026-12-15 8:30|2026-12-22 8:30');
});

test('unchanged scheduled tasks and medication are retained and only removed items are canceled',()=>{
  const run = startReminders();
  assert.equal(run(`(()=>{
    const task={title:'AMORI',body:'Дело',schedule:{at:new Date(2026,11,15,12)},extra:{task:'1'}};
    const med={title:'AMORI',body:'Лекарство',schedule:{on:{hour:9,minute:0}},extra:{health:'treatments'}};
    const first=reminderDelta([task],[med],[],true,()=>false);
    const same=reminderDelta([task],[med],first.add,true,()=>false);
    const removed=reminderDelta([],[],first.add,false,()=>false);
    return [first.add.length,same.add.length,same.cancel.length,removed.cancel.length,removed.cancel[0].id].join('|');
  })()`),'2|0|0|1|10000');
});

test('private notification text hides the task while preserving its route',()=>{
  const run = startReminders([],true);
  assert.equal(run(`(()=>{
    const task={title:'Личное',body:'Название дела',schedule:{at:new Date(2026,11,15,12)},extra:{task:'1'}};
    const note=reminderDelta([task],[],[],true,()=>false).add[0];
    return [note.title,note.body.includes(task.body),note.extra.task].join('|');
  })()`),'AMORI · Напоминание|false|1');
});
