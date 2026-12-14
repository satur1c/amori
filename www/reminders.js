function calendarEventOccurs(event,key) {
  if (!plannerDateValid(event.date) || !plannerDateValid(key) || key < event.date) return false;
  if (event.date === key) return true;
  const start = new Date(event.date+'T12:00:00');
  const date = new Date(key+'T12:00:00');
  switch (event.repeat) {
    case 'daily': return true;
    case 'weekly': return start.getDay() === date.getDay();
    case 'monthly': return start.getDate() === date.getDate();
    case 'yearly': return start.getDate() === date.getDate() && start.getMonth() === date.getMonth();
    default: return false;
  }
}

function calendarReminderNotes(now) {
  const capacity = 40;
  const events = state.events.filter(event => event.id && routineTime(event.time) && Number.isInteger(Number(event.lead)) &&
    event.lead !== null && event.lead !== '' && Number(event.lead) >= 0 && Number(event.lead) <= 10080);
  const deadline = new Date(now);
  deadline.setDate(deadline.getDate()+14);
  const notes = [];
  for (let offset=0;offset<=21;offset++) {
    const date = new Date(now);
    date.setDate(date.getDate()+offset);
    const key = routineDate(date);
    for (const event of events) {
      if (!calendarEventOccurs(event,key)) continue;
      const [hour,minute] = event.time.split(':').map(Number);
      date.setHours(hour,minute,0,0);
      const at = new Date(date.getTime()-Number(event.lead)*60000);
      if (at <= now || at > deadline) continue;
      notes.push({
        title:'AMORI · Календарь',body:event.title,
        schedule:{at,allowWhileIdle:true},extra:{calendarEvent:event.id,calendarDate:key},
      });
    }
  }
  return notes.sort((a,b)=>a.schedule.at-b.schedule.at).slice(0,capacity);
}

function reminderDisplay(note) {
  return state.settings.hideReminderDetails
    ? {...note,title:'AMORI · Напоминание',body:'Открой AMORI, чтобы посмотреть детали.'}
    : note;
}

function reminderSignature(note) {
  return JSON.stringify([note.schedule,note.title,note.body,note.extra]);
}

function reminderDelta(notes,medicine,pending,refreshMedication,staleSnooze) {
  const managed = pending.filter(note => {
    if (note.extra?.amoriReminder) return note.extra.amoriReminder !== 'medicine' || refreshMedication;
    if (note.id >= 100 && note.id < 100000) {
      const isMedication = note.id < 1000 || note.title === 'AMORI · Лекарства';
      return !isMedication || refreshMedication;
    }
    return !!note.extra?.task && staleSnooze(note);
  });
  const retained = new Set();
  const managedIds = new Set(managed.map(item=>item.id));
  const reserved = new Set(pending.filter(item=>!managedIds.has(item.id)).map(item=>item.id));
  const byKey = new Map();
  for (const item of managed) {
    if (!item.extra?.amoriKey) continue;
    const key = item.extra.amoriReminder+':'+item.extra.amoriKey;
    if (!byKey.has(key)) byKey.set(key,[]);
    byKey.get(key).push(item);
  }
  const planned = [
    ...notes.map(note=>({note,group:'activity'})),
    ...medicine.map(note=>({note,group:'medicine'})),
  ];
  const additions = [];
  for (const {note:original,group} of planned) {
    const note = reminderDisplay(original);
    const key = reminderSignature(note);
    const current = byKey.get(group+':'+key)?.pop();
    if (current) {
      retained.add(current.id);
      reserved.add(current.id);
    } else additions.push({note,group,key});
  }
  const starts = {activity:10000,medicine:50000};
  return {
    cancel:managed.filter(item=>!retained.has(item.id)).map(({id})=>({id})),
    add:additions.map(({note,group,key})=>{
      while (reserved.has(starts[group])) starts[group]++;
      return {...note,id:starts[group]++,extra:{...note.extra,amoriReminder:group,amoriKey:key}};
    }),
  };
}
