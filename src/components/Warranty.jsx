"use client";
import { useRef, useState } from 'react';
import './Warranty.css';

const cars = [
  {
    "name": "Toyota SW4 GR Sport",
    "slug": "suv",
    "coords": [
      [
        235,
        183
      ],
      [
        420,
        355
      ],
      [
        423,
        137
      ],
      [
        163,
        321
      ]
    ]
  },
  {
    "name": "Toyota Hilux",
    "slug": "pickup",
    "coords": [
      [
        216,
        180
      ],
      [
        398,
        351
      ],
      [
        410,
        135
      ],
      [
        137,
        322
      ]
    ]
  },
  {
    "name": "Toyota Corolla",
    "slug": "sedan",
    "coords": [
      [
        206,
        222
      ],
      [
        430,
        352
      ],
      [
        404,
        150
      ],
      [
        143,
        324
      ]
    ]
  },
  {
    "name": "Peugeot 208",
    "slug": "hatch",
    "coords": [
      [
        217,
        204
      ],
      [
        439,
        349
      ],
      [
        419,
        143
      ],
      [
        182,
        312
      ]
    ]
  }
];
const parts = [
  [
    "motor",
    "Motor y fluidos",
    "En el taller revisamos el funcionamiento del motor y controlamos los niveles de los fluidos."
  ],
  [
    "disco",
    "Frenos y tren delantero",
    "Revisamos los frenos y los componentes del tren delantero antes de publicar el vehículo."
  ],
  [
    "scanner",
    "Diagnóstico electrónico",
    "Conectamos un escáner para consultar los códigos de falla registrados por el vehículo."
  ],
  [
    "doc",
    "Documentación",
    "Verificamos el dominio, las patentes, las infracciones y las inhibiciones. Nuestra gestoría se ocupa de la transferencia."
  ]
];
const inspections = [
  ['motor', 'Control de aceite con la varilla del motor'],
  ['frenos', 'Disco de freno delantero, pinza y suspensión con la rueda desmontada'],
  ['diagnostico', 'Escáner conectado al sistema electrónico del vehículo']
];
const whatsapp = text => 'https://wa.me/5492974045378?text=' + encodeURIComponent(text);

function Icon({name}) {
  return <svg className="ico" aria-hidden="true" viewBox="0 0 24 24"><use href={'#w-' + name} /></svg>;
}

export default function Warranty() {
  const [model, setModel] = useState(0);
  const [active, setActive] = useState(0);
  const [detail, setDetail] = useState(false);
  const stage = useRef(null);
  const [trade, setTrade] = useState(false);
  const [finance, setFinance] = useState(false);
  const car = cars[model];
  const phrase = trade && finance
    ? 'Quiero entregar mi usado y financiar la diferencia. ¿Qué datos necesitan para armar una propuesta?'
    : trade ? 'Me gustaría entregar mi usado como parte de pago. ¿Podemos coordinar una tasación?'
      : finance ? 'Me interesan las opciones de financiación. ¿Qué alternativas de anticipo y cuotas tienen?'
        : 'Quisiera consultar el precio de contado y coordinar una visita a la agencia.';
  const message = 'Hola, AutoSporting. ' + phrase;
  const consultation = 'Hola, AutoSporting. ¿Qué cobertura y qué plazo de garantía ofrecen para el modelo ' + car.name + '?';

  function showInspection(i, fromCar = false) {
    setActive(i);
    setDetail(i < inspections.length);
    if(fromCar && i < inspections.length) {
      document.getElementById('w-tab'+i)?.focus({ preventScroll:true });
    }
    const region = stage.current;
    if (!region || !window.matchMedia('(max-width:870px)').matches) return;
    const bounds = region.getBoundingClientRect();
    if (bounds.top < 74 || bounds.bottom > window.innerHeight) {
      const reduced = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
      region.scrollIntoView({ block:'start', behavior:reduced?'instant':'smooth' });
    }
  }

  function backToCar() {
    setDetail(false);
    document.getElementById('w-tab'+active)?.focus({preventScroll:true});
  }

  function step(delta) {
    if(detail) setActive((active+delta+inspections.length)%inspections.length);
    else setModel((model+delta+cars.length)%cars.length);
  }

  function selectControl(event, i, prefix) {
    const jumps = { ArrowLeft: i-1, ArrowUp: i-1, ArrowRight: i+1, ArrowDown: i+1, Home: 0, End: parts.length-1 };
    if(!Object.hasOwn(jumps, event.key)) return;
    event.preventDefault();
    const next = (jumps[event.key]+parts.length) % parts.length;
    document.getElementById(prefix + next)?.focus({preventScroll:true});
    if(prefix==='w-pin') setActive(next);
    else showInspection(next);
  }

  return (
    <div className="as-warranty">

      <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style={{position:"absolute"}} aria-hidden="true"><defs>
      <symbol id="w-arrow" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></symbol>
      <symbol id="w-back" viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7"/></symbol>
      <symbol id="w-up" viewBox="0 0 24 24"><path d="M5 19 19 5M6 5h13v13"/></symbol>
      <symbol id="w-plus" viewBox="0 0 24 24"><path d="M4 12h16M12 4v16"/></symbol>
      <symbol id="w-chat" viewBox="0 0 24 24"><path d="M21.5 11.5a9.5 9.5 0 0 1-14 8.4L2 21.5l1.5-5.6a9.5 9.5 0 1 1 18-4.4Z"/><path d="M7.5 7.5v1c0 3.3 4.7 8 8 8h1l1-2.3-3-1.7-1.2 1.1a12 12 0 0 1-3.4-3.4l1.1-1.1-1.5-3Z" strokeWidth="1.35"/></symbol>
      <symbol id="w-motor" viewBox="0 0 24 24"><path d="M2 9v6m0-3h3m0-4h3l2-2h5l2 3h2v2h1l2-2v9l-2-2h-1v3h-8l-3-3H5ZM9 3h7m-3.5 0v3"/></symbol>
      <symbol id="w-disco" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="3"/><path d="M18.5 12A6.5 6.5 0 0 0 12 5.5M6 12h.1m1.7 4.1h.1m4.1 2h.1m4-2h.1"/></symbol>
      <symbol id="w-scanner" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="15" rx="2"/><path d="M6 11h3l2-4 3 7 1-3h3M9 21h6m-3 0v-3"/></symbol>
      <symbol id="w-doc" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M8 14l3 3 5-5"/></symbol>
      <symbol id="w-shield" viewBox="0 0 24 24"><path d="M12 2q4 3 9 3v6q0 7-9 11-9-4-9-11V5q5 0 9-3Z"/><path d="m8 12 3 3 5-6"/></symbol>
      <symbol id="w-thought" viewBox="0 0 24 24"><path d="M3 4h18v13H10l-6 4v-4H3ZM7 9h10M7 13h6"/></symbol>
      <symbol id="w-map" viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></symbol>
      </defs></svg>

      <section id="garantia" aria-labelledby="w-title" onKeyDown={e=>{if(detail && e.key==='Escape') backToCar()}}>
      <div className="wrap intro">
      <div className="headline">
      <div className="kicker">Antes de la entrega</div>
      <h2 className="w-title" id="w-title">Nuestra garantía <span>de confianza</span></h2>
      <p className="copy">Cada usado pasa por el taller antes de publicarse. Tocá los puntos del auto o elegí un control para ver el detalle.</p>
      </div>
      <div className="choices" role="group" aria-label="Controles previos a la entrega">
      {parts.map(([icon, title, description], i) => (
          <div className="option" key={icon}>
            <button id={'w-tab'+i} type="button" aria-expanded={active===i}
              aria-controls={'w-part'+i+' w-visual'} onClick={()=>detail && active===i ? backToCar() : showInspection(i)}
              onKeyDown={e=>selectControl(e,i,'w-tab')}>
              <Icon name={icon} />{title}<i className="open" aria-hidden="true" />
            </button>
            <div id={'w-part'+i} className="expl" role="region" aria-labelledby={'w-tab'+i} aria-hidden={active!==i}>
              <div><p>{description}</p></div>
            </div>
          </div>
        ))}
      </div>
      <figure className="stage" id="w-visual" ref={stage}>
      <div className={detail?"vehicle inspecting":"vehicle"}>
      {cars.map((vehicle,i)=>(
          <img key={vehicle.slug} src={'/portada/imagenes/galeria-'+vehicle.slug+'.webp'}
            width="766" height="510" alt={vehicle.name} className={!detail && model===i?'on':''} aria-hidden={detail || model!==i} />
        ))}
      {inspections.map(([slug,description],i)=>(
          <img key={slug} className={detail && active===i?'closeup on':'closeup'}
            src={'/portada/imagenes/control-'+slug+'.webp'} loading="lazy"
            alt={description} aria-hidden={!detail || active!==i} />
        ))}
      {detail && (
        <button className="return-car" type="button" onClick={backToCar}>
          <Icon name="back" /> Volver al auto
        </button>
      )}
      {!detail && parts.map(([icon,title],i)=>(
          <button className="pin" id={'w-pin'+i} type="button" key={icon}
            aria-pressed={active===i} aria-controls={'w-part'+i} title={title}
            aria-label={'Ver control de '+title.toLowerCase()}
            style={{left:(100*car.coords[i][0]/766)+'%', top:(100*car.coords[i][1]/510)+'%'}}
            onClick={()=>showInspection(i,true)} onKeyDown={e=>selectControl(e,i,'w-pin')}>
            <i><Icon name="plus" /></i>
          </button>
        ))}
      </div>
      <figcaption className="caption row split">
      <div><div className="model" id="model" aria-live="polite">{detail?parts[active][1]:car.name}</div>
        <p>Imagen ilustrativa · <span id="label">{detail?'Control en taller':parts[active][1]}</span></p></div>
      <div className="row actions">
        <button className="round" type="button" onClick={()=>step(-1)} aria-label={detail?'Ver control anterior':'Ver vehículo anterior'}><Icon name="back" /></button>
        <button className="round" type="button" onClick={()=>step(1)} aria-label={detail?'Ver control siguiente':'Ver vehículo siguiente'}><Icon name="arrow" /></button>
      </div>
      </figcaption>
      </figure>
      </div>
      <div className="wrap line row">
      <Icon name="shield" />
      <div className="line-text"><strong>¿Qué garantía tiene tu auto?</strong>
      <p>Los usados cuentan con garantía mecánica y de documentación. Los 0 km tienen garantía oficial de fábrica. Consultanos por la cobertura y el plazo del modelo que te interesa.</p>
      </div>
      <a className="cta ghost" href={whatsapp(consultation)} target="_blank" rel="noopener noreferrer">Consultar garantía <Icon name="up" /></a>
      </div>
      </section>
      <section className="buy" id="compra" aria-labelledby="how"><div className="wrap buy-grid">
      <div>
      <div className="kicker">Tu próxima compra</div><h2 id="how">De la búsqueda<br />a las llaves</h2>
      <ol className="steps">
      <li><strong>Elegí el auto</strong><p>Recorré el <a style={{textDecoration:"underline", textUnderlineOffset:3}} href="/catalogo">catálogo</a> y vení a verlo a la agencia.</p></li>
      <li><strong>Armemos la propuesta</strong><p>Si tenés un usado, lo tasamos. También podemos evaluar opciones de financiación.</p></li>
      <li><strong>Retirá tu vehículo</strong><p>Nuestro equipo de gestoría se ocupa de los papeles y coordina la entrega con vos.</p></li>
      </ol>
      </div>
      <div className="plan">
      <h3>¿Cómo querés comprar?</h3>
      <div className="check row"><input id="w-trade" type="checkbox" checked={trade} onChange={e=>setTrade(e.target.checked)} /><label htmlFor="w-trade">Entrego mi usado</label><a href="/cotizar">Cotizar <Icon name="up" /></a></div>
      <div className="check row"><input id="w-finance" type="checkbox" checked={finance} onChange={e=>setFinance(e.target.checked)} /><label htmlFor="w-finance">Quiero financiar</label><a href="/financiacion">Ver opciones <Icon name="up" /></a></div>
      <p className="note" aria-live="polite">{message}</p>
      <a className="cta" href={whatsapp(message)} target="_blank" rel="noopener noreferrer"><Icon name="chat" /> Abrir consulta en WhatsApp</a>
      </div>
      </div></section>
      <section aria-label="Experiencias de clientes" className="wrap review row">
      <Icon name="thought" /><p>¿Cómo fue comprar en AutoSporting?</p><a className="textlink" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=AutoSporting+Comodoro+Rivadavia">Leer reseñas en Google <Icon name="up" /></a>
      </section>
      <section className="wrap questions" id="preguntas" aria-labelledby="faq-title">
      <div>
      <div className="kicker">Preguntas frecuentes</div>
      <h2 id="faq-title">Antes de decidir</h2>
      <p className="copy">Si ya tenés un auto en mente, escribinos y revisamos juntos los detalles de esa unidad.</p>
      <a className="textlink" href="/catalogo">Ver catálogo <Icon name="arrow" /></a>
      </div>
      <div>
      <details><summary>¿La inspección y la garantía cubren lo mismo?<i className="open" aria-hidden="true"></i></summary><p>La inspección es la revisión que hacemos antes de publicar un usado. La garantía indica qué cobertura tenés después de la entrega. Pedinos las condiciones del vehículo que elegiste.</p></details>
      <details><summary>¿Qué necesitan para tasar mi usado?<i className="open" aria-hidden="true"></i></summary><p>Contanos la marca, el modelo, el año, el kilometraje y el estado general. Con esos datos podemos empezar y coordinar una revisión en la agencia.</p></details>
      <details><summary>¿Puedo financiar una parte?<i className="open" aria-hidden="true"></i></summary><p>Sí. Tenemos opciones de financiación propia y bancaria. Decinos qué vehículo te interesa y cuánto pensás entregar para revisar las alternativas disponibles.</p></details>
      <details><summary>¿Quién hace la transferencia?<i className="open" aria-hidden="true"></i></summary><p>Contamos con gestoría propia. Revisamos la documentación del vehículo y te acompañamos durante el trámite de transferencia.</p></details>
      </div>
      </section>
      <section className="visit" id="agencia" aria-labelledby="agency-title">
      <picture><source media="(max-width:600px)" srcSet="/portada/imagenes/agencia-pickups-vertical.webp" /><img src="/portada/imagenes/agencia-pickups.webp" alt="Ilustración de la agencia AutoSporting al atardecer" loading="lazy" /></picture>
      <div className="wrap">
      <div className="kicker">Comodoro Rivadavia</div><h2 id="agency-title">Vení a verlos<br />en persona</h2><p>Av. Roca 116 · Chubut</p>
      <div className="row"><a className="cta" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&amp;query=AutoSporting+Av.+Roca+116+Comodoro+Rivadavia+Argentina"><Icon name="map" /> Cómo llegar</a><a className="cta ghost" target="_blank" rel="noopener noreferrer" href="https://wa.me/5492974045378?text=Hola%2C%20quiero%20coordinar%20una%20visita%20a%20la%20agencia.">Coordinar visita <Icon name="up" /></a></div>
      </div>
      </section>

      <footer><div className="wrap">
      <div className="ft">
      <a className="brand" href="#recorrido"><img alt="AutoSporting" src="/logo-header-final-user.png" /></a>
      <a href="/catalogo">Catálogo</a><a href="/nosotros">Nosotros</a><a href="tel:+542974045378">297 404 5378</a><a target="_blank" rel="noopener noreferrer" href="https://instagram.com/autosporting.cr">@autosporting.cr</a></div>
      <small>© {new Date().getFullYear()} AutoSporting · Comodoro Rivadavia, Chubut</small>
      </div></footer>
    </div>
  );
}
