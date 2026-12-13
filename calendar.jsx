import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';

const key=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const today=key(new Date());
const dateOf=s=>new Date(s+'T12:00');
const label=(s,options)=>dateOf(s).toLocaleDateString('es-ES',options);
function halfHourAfter(start) {
  // Calendar entries use local wall-clock times, independent of the browser timezone.
  const instant = new Date(start + ':00Z');
  instant.setUTCMinutes(instant.getUTCMinutes() + 30);
  return instant.toISOString().slice(0,16);
}
function EventDate({name, caption, value, onChange}) {
  const [day, time] = value.split('T');
  const [month, setMonth] = useState(null);
  const [timeStep,setTimeStep] = useState(null);
  const [hour,setHour] = useState('');
  const timeTrigger = useRef(null);
  function closeTime() {
    setTimeStep(null);
    timeTrigger.current.focus();
  }
  function chooseMinute(minute) {
    onChange(day+'T'+hour+':'+minute);
    closeTime();
  }
  const trigger = useRef(null);
  function closePicker() {
    setMonth(null);
    trigger.current.focus();
  }
  const monthStart = month && new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = monthStart && (monthStart.getDay() + 6) % 7;
  const count = month && new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return <fieldset className="event-date">
    <legend>{caption}</legend>
    <input type="hidden" name={name} value={value}/>
    <div className="date-fields">
      <button type="button" ref={trigger} className="date-trigger" aria-expanded={!!month}
        aria-label={caption + ': ' + day} onClick={()=>{setTimeStep(null);setMonth(month ? null : dateOf(day));}}>
        {label(day,{day:'numeric',month:'short',year:'numeric'})} <span aria-hidden="true">▾</span>
      </button>
      <button type="button" className="time-trigger" ref={timeTrigger}
        aria-label={'Hora de '+caption.toLowerCase()+': '+time} aria-expanded={!!timeStep}
        onClick={()=>{setMonth(null);setHour(time.slice(0,2));setTimeStep(timeStep?null:'hour');}}>
        <span className="clock-icon" aria-hidden="true"/>{time}
      </button>
    </div>
    {timeStep && <div className="time-picker" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();closeTime();}}}>
      <div className="time-picker-head">
        <strong aria-live="polite">{timeStep==='hour'?'Elige la hora':'Minutos para las '+hour+' h'}</strong>
        {timeStep==='minute'&&<button type="button" className="link" onClick={()=>setTimeStep('hour')}>Cambiar hora</button>}
      </div>
      <div className="time-grid">
        {Array.from({length:timeStep==='hour'?24:12},(_,i)=>{
          const number=String(timeStep==='hour'?i:i*5).padStart(2,'0');
          return <button type="button" key={timeStep+number} aria-pressed={number===(timeStep==='hour'?hour:time.slice(3))}
            onClick={()=>{if(timeStep==='minute')chooseMinute(number);else{setHour(number);setTimeStep('minute');}}}>{number}</button>;
        })}
      </div>
      {timeStep==='minute'&&<label className="exact-minute">Minuto exacto
        <select value="" onChange={e=>chooseMinute(e.target.value)}>
          <option value="" disabled>Elegir…</option>
          {Array.from({length:60},(_,i)=>String(i).padStart(2,'0')).map(m=><option key={m}>{m}</option>)}
        </select>
      </label>}
    </div>}
    {month && <div className="date-picker" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();closePicker();}}}>
      <div className="month-nav">
        <button type="button" aria-label="Mes anterior" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}>‹</button>
        <strong aria-live="polite">{month.toLocaleDateString('es-ES',{month:'long',year:'numeric'})}</strong>
        <button type="button" aria-label="Mes siguiente" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}>›</button>
      </div>
      <div className="picker-days">
        {['L','M','X','J','V','S','D'].map(d=><small key={d}>{d}</small>)}
        {Array.from({length:count},(_,i)=>{
          const date=key(new Date(month.getFullYear(),month.getMonth(),i+1));
          return <button key={date} type="button" aria-label={date} aria-pressed={day===date}
            style={i===0?{gridColumnStart:offset+1}:undefined}
            onClick={()=>{onChange(date+'T'+time);closePicker();}}>{i+1}</button>;
        })}
      </div>
    </div>}
  </fieldset>;
}
function organizerStyle(id) {
  // Golden-angle spacing keeps consecutive sign-ups visually distinct.
  const hue = (325 + (id - 1) * 137.508) % 360;
  return {'--owner-hue': hue};
}
async function api(action,data){
  const res=await fetch('/api/'+action,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});
  const body=await res.json().catch(()=>({}));
  if(!res.ok)throw Object.assign(new Error(body.error||'No se pudo completar la operación.'),{status:res.status});
  return body;
}
function App(){
  const [agenda,setAgenda]=useState(null),[register,registration]=useState(false),[error,fail]=useState('');
  const [openRegistration,setOpenRegistration]=useState(false);
  const [selected,select]=useState(today),[entry,edit]=useState(null),[busy,lock]=useState(false);
  async function load(){try{setAgenda(await api('agenda'));}catch(e){if(e.status===401)setAgenda(null);else throw e;}}
  useEffect(()=>{load().catch(e=>fail(e.message));},[]);
  const uid=agenda?.user;
  useEffect(()=>{
    if(uid)return;
    const refresh=()=>api('registro').then(({abierto})=>{
      setOpenRegistration(abierto);
      if(!abierto)registration(false);
    }).catch(()=>{setOpenRegistration(false);registration(false);});
    refresh();
    window.addEventListener('focus',refresh);
    return ()=>window.removeEventListener('focus',refresh);
  },[uid]);
  useEffect(()=>{if(!uid)return;const tick=()=>load().catch(e=>fail(e.message));const id=setInterval(tick,20000);window.addEventListener('focus',tick);return()=>{clearInterval(id);window.removeEventListener('focus',tick);};},[uid]);
  async function run(fn){lock(true);fail('');try{await fn();}catch(e){fail(e.message);}finally{lock(false);}}
  const brand=<span className="brand"><b aria-hidden="true">✳</b> Calendario común</span>;
  const message=error&&<p role="alert">{error}</p>;
  if(!agenda)return <main className="auth"><section className="cover">{brand}<div><small>AGENDA COMUNITARIA</small><h1>Calendario <br/>compartido</h1><p>Un espacio para organizar las actividades de la comunidad.</p></div></section><section className="login"><form onSubmit={e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));run(async()=>{await api(register?'register':'login',data);await load();});}}><div className="seal" aria-hidden="true">✳</div><h2>{register?'Crear cuenta':'Iniciar sesión'}</h2><label>Usuario<input autoComplete="username" name="name" required maxLength="60"/></label><label>Contraseña<input autoComplete={register?'new-password':'current-password'} type="password" name="password" required minLength={register?10:1} maxLength="256"/></label>{register&&<p>Mínimo 10 caracteres.</p>}{message}<button disabled={busy}>{register?'Crear cuenta':'Entrar al calendario'}</button>{openRegistration&&<button type="button" className="link" onClick={()=>{registration(!register);fail('');}}>{register?'Ya tengo cuenta':'Crear una cuenta'}</button>}</form></section></main>;
  const current=dateOf(selected),y=current.getFullYear(),m=current.getMonth();
  const first=new Date(y,m,1),offset=(first.getDay()+6)%7;
  const days=Array.from({length:Math.ceil((offset+new Date(y,m+1,0).getDate())/7)*7},(_,i)=>key(new Date(y,m,i-offset+1)));
  const events=d=>agenda.events.filter(e=>e.start<d+'T24:00'&&e.end>d+'T00:00');
  const visibleEvents = agenda.events.filter(e =>
    e.start < days[days.length - 1] + 'T24:00' && e.end > days[0] + 'T00:00'
  );
  const organizers = new Map(visibleEvents.map(e => [e.owner, e.name]));
  const create=()=>{fail('');edit({title:'',place:'',start:selected+'T10:00',end:halfHourAfter(selected+'T10:00')});};
  const move=n=>select(key(new Date(y,m+n,1)));
  return <><header>{brand}<button className="ghost" onClick={()=>run(async()=>{await api('logout',{});edit(null);setAgenda(null);})}>Cerrar sesión</button></header><main className="dashboard"><section className="heading"><div><small>{agenda.is_admin?'ADMINISTRADOR':'AGENDA COMUNITARIA'}</small><h1>Calendario común</h1></div><button onClick={create}>＋ Crear evento</button></section>{!entry&&message}<div className="layout"><section className="panel"><div className="toolbar"><h2>{label(selected,{month:'long',year:'numeric'})}</h2><div><button className="ghost" onClick={()=>move(-1)} aria-label="Mes anterior">‹</button><button className="ghost" onClick={()=>select(today)}>Hoy</button><button className="ghost" onClick={()=>move(1)} aria-label="Mes siguiente">›</button></div></div>{organizers.size > 0 && <ul className="organizers" aria-label="Organizadores del calendario">
    {Array.from(organizers, ([id, name]) =>
      <li key={id} style={organizerStyle(id)}><i className="owner-dot" aria-hidden="true"/>{name}</li>
    )}
  </ul>}<div className="grid">{['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(s=><small key={s}>{s}</small>)}{days.map(d=><button key={d} aria-label={d+', '+events(d).length+' eventos'} aria-pressed={d===selected} className={'day '+(d===selected?'selected ':'')+(d===today?'today ':'')+(dateOf(d).getMonth()!==m?'muted':'')} onClick={()=>select(d)}><strong>{dateOf(d).getDate()}</strong>{events(d).slice(0,2).map(e=><span key={e.id} style={organizerStyle(e.owner)} title={e.title + " · " + e.name}>{e.title}</span>)}{events(d).length>2&&<em>+{events(d).length-2}</em>}</button>)}</div></section><aside><small>ACTIVIDADES DEL DÍA</small><h2>{label(selected,{weekday:'long',day:'numeric',month:'long'})}</h2>{!events(selected).length&&<p>No hay actividades para este día.</p>}{events(selected).map(e=><article key={e.id} style={organizerStyle(e.owner)}><small>{e.start.replace('T',' · ')} → {e.end.replace('T',' · ')}</small><h3>{e.title}</h3>{e.place&&<p>{e.place}</p>}<p className="organizer"><i className="owner-dot" aria-hidden="true"/>Organiza {e.name}</p>{(e.owner===uid||agenda.is_admin)&&<button className="ghost" onClick={()=>{fail('');edit(e);}}>Editar</button>}</article>)}</aside></div></main>{entry&&<dialog open className="event-editor" aria-labelledby="editor"><form onSubmit={ev=>{ev.preventDefault();const data={...entry,...Object.fromEntries(new FormData(ev.target))};run(async()=>{await api('save',data);select(data.start.slice(0,10));await load();edit(null);});}}><div className="editor-banner"><h2 id="editor">{entry.id?'Editar evento':'Crear evento'}</h2>{entry.id&&<span className="editor-owner" style={organizerStyle(entry.owner)}><i className="owner-dot" aria-hidden="true"/>Organiza {entry.name}</span>}</div><div className="editor-fields"><label>Actividad<input name="title" defaultValue={entry.title} required maxLength={120}/></label>
    <EventDate name="start" caption="Inicio" value={entry.start} onChange={start=>{
      const sameDay=entry.start.slice(0,10)===entry.end.slice(0,10);
      let end = entry.end;
      const time = start.slice(11);
      if (time && time !== entry.start.slice(11)) {
        end = halfHourAfter(start);
      } else if (sameDay) {
        end = start.slice(0,10) + entry.end.slice(10);
      }
      edit({...entry,start,end});
    }}/>
    <EventDate name="end" caption="Fin" value={entry.end} onChange={end=>edit({...entry,end})}/>
    <label>Lugar (opcional)<input name="place" defaultValue={entry.place} maxLength={180}/></label>{message}</div><div className="actions"><button disabled={busy}>Guardar</button><button type="button" className="ghost" onClick={()=>{edit(null);fail('');}}>Cancelar</button>{entry.id&&<button type="button" className="link" disabled={busy} onClick={()=>{if(confirm('¿Eliminar «'+entry.title+'» de '+entry.name+'?'))run(async()=>{await api('delete',{id:entry.id});await load();edit(null);});}}>Eliminar</button>}</div></form></dialog>}</>;
}
createRoot(document.getElementById('root')).render(<App/>);
