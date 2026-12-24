// All mutable camera and gallery state belongs to one mounted home page.
export function mountTour(root) {
  const $ = (query, parent = root) => parent.querySelector(query);
  const $$ = (query, parent = root) => Array.from(parent.querySelectorAll(query));
  const abort = new AbortController();
  function listen(node, event, handler, options) {
    node.addEventListener(event, handler, { ...options, signal: abort.signal });
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let introTimer = 0;
  const stage=$('#recorrido'), hero=$('.hero');
  const deck=$$('.planos button'), shots=$$('.toma'), next=$('#recorrer');
  const titleText=$('#recorrer span'), head=root;
  const patio=$('#patio'), sky=$('#fondo'), floor=$('#piso'), left=$('#fila-izq'), right=$('#fila-der');
  const detail=$('#detalle'), local=$('#local'), shadows=$('.sombras');
  const exitShot=$('#retroceso'), skyTall=$('#exterior'), ground=$('#asfalto');
  const grille=$('#sw4-frente'), body=$('#sw4-cuerpo'), contact=$('#contacto-suelo'), chrome=$('#cromo');
  const verticalPlate=matchMedia('(max-aspect-ratio:93/100)');
  const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const ease=(a,b,x)=>{let u=clamp((x-a)/(b-a));return u*u*(3-2*u)};
  const gauss=(x,s)=>Math.exp(-x*x/(s*s));
  const css=(node,key,val)=>{if(node.style[key]!==val) node.style[key]=val};
  const opacity=(node,n)=>css(node,'opacity',String(Math.round(clamp(n)*1000)/1000));
  const place=(el,x,y,s)=>css(el,'transform','translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) scale('+s.toFixed(6)+')');
  const create=(parent,cls,x=0,y=0)=>{
    const el=document.createElement('div');
    el.className=cls;
    el.style.left=x+'px';el.style.top=y+'px';
    parent.appendChild(el);
    return el;
  };
  // Siluetas en las coordenadas originales de la fotografía de 1672 × 941.
  const group=$('#coches');
  function car(path,x,base,width,lights){
    const el=create(group,'unidad'), shadow=create(el,'sombra',x-width*.77,base-99);
    shadow.style.cssText+='width:'+width*1.54+'px;height:157px';
    const reflections=create(el,'espejos');
    lights.forEach(([x,y])=>create(reflections,'reflejo',x,base+187));
    create(el,'silueta').style.clipPath='path("'+path+'")';
    const glow=create(el,'encendido');
    lights.forEach(([x,y])=>{create(glow,'luces',x,y);create(glow,'haz',x,y)});
    return {el,glow,reflections,x,base};
  }
  const hilux=car('M135 616 L135 585 139 565 145 553 145 544 158 512 Q161 502 180 499 L232 490 222 480 224 473 244 465 251 470 Q275 434 310 419 Q330 411 387 411 L396 411 400 396 398 411 Q493 409 519 418 Q548 428 566 490 L600 495 606 513 600 580 596 645 593 679 Q580 696 551 681 L544 645 522 656 510 665 Q506 732 458 724 L432 723 Q416 713 415 677 L393 678 Q386 692 341 685 L334 677 227 678 Q221 739 155 717 L144 686 143 651 135 638 Z',370,721,495,[[175,533],[421,527]]);
  const peugeot=car('M1088 566 L1095 540 1119 517 Q1154 442 1197 446 L1244 443 1242 429 1247 442 Q1364 442 1380 452 Q1402 465 1439 507 L1451 502 Q1479 505 1470 520 L1462 523 Q1517 536 1526 558 L1540 592 1546 652 1540 680 1527 686 Q1525 730 1471 724 Q1449 721 1442 693 L1287 693 1230 687 Q1222 731 1185 723 Q1165 721 1157 671 L1132 663 Q1128 702 1098 694 L1087 678 1084 635 Z',1312,722,490,[[1269,576],[1511,580]]);
  const toyota=car('M601 688 L601 576 608 532 620 501 635 477 637 465 620 465 Q593 463 596 447 Q597 433 626 430 L641 432 642 448 652 447 Q682 376 701 367 L715 363 Q721 348 735 355 L738 360 Q842 353 940 360 Q952 345 963 363 Q990 364 1026 455 L1038 454 1034 434 Q1044 423 1079 437 Q1093 452 1081 460 L1060 466 1044 465 1050 481 1064 505 1079 552 1081 678 1076 695 1076 749 Q1076 787 1050 781 L1011 781 Q992 774 995 721 L684 722 Q683 781 659 781 L623 781 Q601 781 601 750 Z',842,781,550,[[649,517],[1030,517]]);
  // Perspective projection of the three planes meeting at the vanishing point.
  // For each (u,v) on the source plate, inverse distance is a linear function
  // of displacement from the horizon (ground) or from the axis (side walls).
  function plane(el,dx,dy,F,cx,cy,travel,rise,truck){
    const k=-836*dx-540*dy, wx=-travel*dx, wy=-travel*dy, w=1-travel*k;
    const a=F*(1-truck*dx)+cx*wx, b=F*rise*dx+cy*wx;
    const c=-F*truck*dy+cx*wy, d=F*(1+rise*dy)+cy*wy;
    const tx=cx*w-F*(836+truck*k), ty=cy*w+F*(rise*k-540);
    const m=[a,b,0,wx,c,d,0,wy,0,0,1,0,tx,ty,0,w];
    css(el,'transform','matrix3d('+m.join(',')+')');
  }
  let w=0,h=0,range=0,origin=0,phone=false,ready=false,index=-1;
  const mapLink=$('.mapa');
  const requestedShot=new URLSearchParams(location.search).get('escena');
  const initialScene=requestedShot==='alejamiento'?2:['panoramica','playa','sw4','agencia'].indexOf(requestedShot);
  const pullStart=13.33, pullEnd=19.95;
  // Start where the camera begins to move, skipping the old opening hold.
  const stops=[4.3,8.4,11.8,20.2];
  const positions=[0,.30,.53,.96];
  // Both scrolling and scene buttons use the same reversible camera path.
  function frameAt(fraction){
    const i=positions.findIndex(p=>p>=fraction);
    if(i<0)return stops[3];
    if(i===0)return stops[0];
    const u=(fraction-positions[i-1])/(positions[i]-positions[i-1]);
    return lerp(stops[i-1],stops[i],u);
  }
  function setIndex(i){
    if(index===i)return;
    index=i;
    if(!ready)$('#poster').hidden=i>1;
    if(i!==3 && document.activeElement===mapLink)next.focus({preventScroll:true});
    shots.forEach((shot,k)=>shot.setAttribute('aria-hidden',String(k!==i)));
    deck.forEach((b,k)=>{if(i===k)b.setAttribute('aria-current','step');else b.removeAttribute('aria-current')});
    titleText.textContent=i===3?'Explorá por estilo':'Deslizá para explorar';
    next.setAttribute('aria-label',i===3?'Ir a Explorar por estilo':'Avanzar al siguiente plano');
  }
  function fleet(t){
    // Camera position in units of the original distance to the SW4.
    const back=ease(4.3,8.2,t), forward=ease(7.3,10.9,t);
    const lift=ease(5.5,8,t)*(1-ease(8.4,10.3,t));
    const breath=Math.sin(t*.65);
    const offset=1.54*forward-.24*back+.009*breath;
    const rail=lift*42*Math.sin((t-6.4)*1.16);
    const boom=lift*63;
    const F=Math.max(w/1640,h/951);

    const S=phone?Math.min(h*.00078,w*.00152):Math.min(h*.000943,w*.000607);
    const cx=w*.5, cy=h*(phone?.53:.542)+h*lift*.036;
    const arc=ease(8.8,10.85,t);
    const horizon=cy-arc*h*.103;
    const vy=horizon+(phone?.013*h:0);
    // The light poles, cars in the distance, and reflective pavement have
    // distinct depths. The back wall stays at infinity as the camera passes.
    const plateF=Math.max(F*1.032,vy/520,(h-vy)/387);
    place(sky,cx-836*plateF,vy-540*plateF,plateF);
    const dist=offset*.92+.065;
    plane(left,-1/3500,0,plateF,cx,vy,dist,boom,rail);
    plane(right,1/3500,0,plateF,cx,vy,dist,boom,rail);
    plane(floor,0,1/239,plateF,cx,vy,dist,boom,rail);
    const sideScale=1.31/Math.max(.24,1.31-offset);
    const sSide=sideScale*S*(phone?.79:1);
    const extra=back*100 + 270*forward + (phone?13:0);
    const mainScale=S/(1+.57*ease(5.78,8.75,t)-offset);
    const level=cy;
    const badgeY=level+mainScale*(boom-7);
    const badgeX=cx+(6-rail)*mainScale;
    const pulse=.45+.13*Math.sin(t*1.45);
    [hilux,peugeot].forEach((item,i)=>{
      const dx=item.x-836+(i?extra:-extra);
      const center=cx+sSide*(dx-rail/1.31);
      const visible=center+265*sSide>0 && center-265*sSide<w;
      css(item.el,'visibility',visible?'visible':'hidden');
      if(!visible)return;
      place(item.el,center-item.x*sSide,level+(boom/1.31-540)*sSide,sSide);
      opacity(item.glow,pulse*.72+gauss(t-8.5,1)*.36);
      opacity(item.reflections,.54);
    });
    place(toyota.el,badgeX-842*mainScale,badgeY-533*mainScale,mainScale);
    opacity(toyota.glow,.4+.13*breath+.62*gauss(t-9.85,.65));
    opacity(toyota.reflections,.68+.07*breath);
    return {badgeX,badgeY,mainScale};
  }
  // Proyección de cámara. El emblema es la referencia común entre las dos ópticas.
  // En un plano físico la profundidad inversa q es afín en los píxeles de referencia.
  // Al mover la cámara, cada punto se proyecta dividiendo por (1 - avance * q).
  function pullBack(t){
    const portrait=verticalPlate.matches, u=clamp((t-pullStart)/(pullEnd-pullStart));
    const arc=ease(0,1,u+.45*u*(1-u));
    const settle=ease(.14,1,u);
    const fit=portrait?w/940*.486:w/1940;
    const endX=portrait?w*.5+(583-470)*w/940:clamp(w*.7-1410*fit,w-1961*fit,0)+1197*fit;
    const endY=portrait?h*.572-18*w/940:h*.58-11*fit;
    const nearSize=Math.max(w/1590,h/920)*(1.04+.22*ease(10.7,13.55,pullStart));
    const badgeRatio=4.96;
    const magnification=Math.pow(nearSize*badgeRatio/fit,1-arc);
    const zoom=fit*magnification;
    // Al frenar, igualar las proyecciones antes de ocultar el primer plano.
    const depthTravel=1-ease(.58,.91,u);
    const dolly=.56*(1-1/magnification)*depthTravel;
    const focal=zoom*(1-dolly);
    const lateral=53*(1-arc)*depthTravel, elevation=32*(1-arc)*depthTravel;
    const sway=Math.sin(Math.PI*u)*(1-u);
    const arcOffset=(portrait?.105:.155)+.09*(1-ease(.16,.46,u));
    const ax=lerp(w*.5,endX,settle)-w*arcOffset*sway;
    const ay=lerp(h*(.493+.066*ease(10.7,13.55,pullStart)),endY,settle)-h*.067*sway;

    function project(el,depth,dx=0,dy=0,unit=1,originX=0,originY=0){
      const X=originX-1197,Y=originY-514;
      if(dolly===0 || (dx===0 && dy===0 && depth===1)){
        place(el,ax+zoom*X,ay+zoom*Y,unit*zoom);
        return;
      }
      const q=depth+dx*X+dy*Y, wx=-dolly*dx*unit,wy=-dolly*dy*unit, w0=1-dolly*q;
      const fx=focal*unit;
      const matrix=[
        fx*(1-lateral*dx)+ax*wx,-fx*elevation*dx+ay*wx,0,wx,
        -fx*lateral*dy+ax*wy,fx*(1-elevation*dy)+ay*wy,0,wy,
        0,0,1,0,
        ax*w0+focal*(X+lateral*(1-q)),ay*w0+focal*(Y+elevation*(1-q)),0,w0
      ];
      css(el,'transform','matrix3d('+matrix.join(',')+')');
    }

    // El mismo plano general de alta resolución se usa también en vertical.
    // La toma vertical prolonga el cielo y el piso por fuera de su encuadre.
    const depth=.605, slope=.000052;
    const extension=portrait && u>.11;
    opacity(skyTall,extension?1:0);
    if(extension)project(skyTall,depth,slope,0,1/.486,-1/.486,-722/.486);
    project(local,depth,slope);
    const moving=1-ease(.91,1,u);
    const floorVisible=ease(.04,.17,u)*(1-ease(.73,.93,u));
    opacity(local,portrait?moving:1);
    if(moving>0){
      const roadSlope=.0028;
      if(floorVisible>0)project(ground,depth-78*roadSlope,slope,roadSlope);
      if(floorVisible>0)project(contact,1,0,0,1,970,635);
      project(grille,1,0,0,1,1070,340);
      // La cara lateral se aleja de la cámara a partir del guardabarros.
      const sideSlope=-.00043;
      project(body,1-(1444-1197)*sideSlope,sideSlope,0,1,1440,340);
    }
    opacity(ground,floorVisible*.88);
    opacity(contact,floorVisible*.92);
    opacity(grille,moving);
    opacity(body,moving);

    // Reencuadrar el detalle del cromado sobre el óvalo sin un corte a blanco.
    if(u>.54)return 0;
    const yaw=ease(.004,.185,u);
    const k=zoom/badgeRatio, z=-.000224*yaw;
    const X=837,Y=355, q=1-X*z;
    const d=k*(1+.078*yaw), tilt=-.026*k*yaw;
    const m=[k+ax*z,tilt+ay*z,0,z,0,d,0,0,0,0,1,0,ax*q-X*k,ay*q-Y*d-X*tilt,0,q];
    css(detail,'transform','matrix3d('+m.join(',')+')');
    // Mantener nítido el emblema mientras los extremos del capó salen del campo.
    const handoff=ease(.178,.54,u);
    const edge=1-ease(.016,.171,u);
    const inner=9+55*edge,outer=19+107*edge;
    css(detail,'maskImage','linear-gradient(transparent,#000 7%,#000 92%,transparent),radial-gradient(ellipse at 50.06% 37.73%,black '+inner+'%,transparent '+outer+'%)');
    css(detail,'filter',u<.215?'blur('+(1.9*gauss(u-.105,.045)).toFixed(2)+'px) saturate('+(1-.4*yaw).toFixed(2)+')':'saturate(.6)');
    opacity(chrome,.47*gauss(u-.22,.04));
    return 1-handoff;
  }
  let wideShotReady=false;
  function render(t){
    const introOpacity=1-ease(10.03,10.57,t);
    const pulling=t>=pullStart;
    const endAlpha=ease(pullStart,pullStart+.42,t);
    const macroAlpha=pulling?(wideShotReady && t>=pullEnd?0:pullBack(t)):ease(10.03,10.57,t);
    wideShotReady=t>=pullEnd;
    css(patio,'visibility',introOpacity>.001?'visible':'hidden');
    let alignment;
    if(introOpacity>.001)alignment=fleet(t);
    opacity(patio,introOpacity);
    if(!pulling && macroAlpha>0){
      css(detail,'maskImage','');
      css(detail,'filter','');
      opacity(chrome,0);
      const scale=Math.max(w/1590,h/920);
      const settle=ease(10.03,10.57,t), push=ease(10.7,13.55,t);
      const k=scale*(1.04+.22*push);
      const targetY=h*(.493+.066*push);
      const targetX=w*.5;
      const s=alignment?lerp(.302*alignment.mainScale,k,settle):k;
      const x=alignment?lerp(alignment.badgeX,targetX,settle):targetX;
      const y=alignment?lerp(alignment.badgeY,targetY,settle):targetY;
      place(detail,x-837*s,y-355*s,s);
    }
    opacity(detail,macroAlpha);
    opacity(exitShot,endAlpha);
    css(shadows,'backgroundColor','rgba(0,5,15,'+(.23*macroAlpha+.03*endAlpha).toFixed(3)+')');
    const i=t<6.3?0:t<10.5?1:t<15.2?2:3;
    setIndex(i);
    const weights=[1-ease(5.78,6.47,t),ease(6.18,6.95,t)-ease(9.83,10.49,t),ease(10.46,11.23,t)-ease(13.15,13.94,t),ease(17.18,18.38,t)];
    const mapActive=weights[3]>.35 && i===3;
    if(mapLink.tabIndex!==(mapActive?0:-1))mapLink.tabIndex=mapActive?0:-1;
    shots.forEach((shot,j)=>{
      const a=weights[j];
      opacity(shot,a);
      if(a>0){
        const sign=(j===0?t<5:t<stops[j])?1:-1;
        const dy=(1-a)*sign*25;
        css(shot,'transform','translate3d(0,'+dy.toFixed(2)+'px,0)');
      }
    });
    // Legibility follows the framing, without flattening the paint or lamps.
    hero.style.setProperty('--sombra-macro',macroAlpha.toFixed(3));
    hero.style.setProperty('--sombra-local',endAlpha.toFixed(3));
  }
  let raf=0,last=0,scrollTimer=0;
  let current=stops[0],aim=current;
  // Don't leave a flash, transparent title, or two overlapping details on screen
  // when a user lifts a finger partway through a transition.
  function clearFrame(value){
    for (const [a,b,l,r] of [[5.78,6.96,5.65,7.14],[9.84,11.19,9.72,11.3],[13.4,14.56,13.15,14.74],[17.18,18.38,17.12,18.42]]){
      if(value>a&&value<b)return value<(a+b)/2?l:r;
    }
    return value;
  }
  // Only render while catching up to an input. An idle page stays on its frame.
  function request(){
    if(!raf && !abort.signal.aborted && !document.hidden && !panorama.open && current!==aim){
      raf=requestAnimationFrame(tick);
    }
  }
  function tick(now){
    raf=0;
    if(document.hidden || panorama.open){last=0;return}
    const dt=last?Math.min((now-last)/1000,.1):1/60;
    current=lerp(current,aim,1-Math.exp(-16*dt));
    if(Math.abs(current-aim)<.003)current=aim;
    render(current);
    last=current===aim?0:now;
    request();
  }
  function scrolled(instant=false){
    const y=Math.max(0,window.scrollY-origin);
    head.classList.toggle('solid',y>range+h*.19);
    if(range<=1 || reduced.matches)return;
    clearTimeout(scrollTimer);
    aim=frameAt(clamp(y/range));
    if(!instant && y>range+h && current===aim)return;
    if(instant || y>range+h){
      last=0;
      current=aim=clearFrame(aim);
      render(current);
      return;
    }
    if(clearFrame(aim)!==aim){
      scrollTimer=window.setTimeout(()=>{
        aim=clearFrame(aim);
        request();
      },145);
    }
    request();
  }
  function resize(){
    wideShotReady=false;
    w=hero.offsetWidth;h=hero.offsetHeight;
    range=stage.offsetHeight-h;
    origin=stage.getBoundingClientRect().top+window.scrollY;
    phone=w/h<.93;
    if(range<=1 || reduced.matches){
      clearTimeout(scrollTimer);
      current=aim=stops[Math.max(index,0)];
      render(current);
    }
    scrolled(true);
  }
  function jump(id,instant=false){
    if(range<=1 || reduced.matches){
      current=aim=stops[id];
      render(current);
      return;
    }
    window.scrollTo({top:origin+positions[id]*range,behavior:instant?'instant':'smooth'});
    if(instant)scrolled(true);
  }
  listen(reduced,'change',resize);
  listen(next,'click',()=>{
    if(index===3)$('#busqueda').scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
    else jump(index+1);
  });
  deck.forEach((b,i)=>{
    listen(b,'click',()=>jump(i));
    listen(b,'keydown',e=>{
      if(e.key!=='ArrowLeft' && e.key!=='ArrowRight')return;
      e.preventDefault();
      const dest=(i+(e.key==='ArrowRight'?1:-1)+deck.length)%deck.length;
      deck[dest].focus({preventScroll:true});
      jump(dest);
    });
  });
  let touch;
  listen(hero,'touchstart',e=>{
    touch=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null;
  },{passive:true});
  listen(hero,'touchcancel',()=>{touch=null},{passive:true});
  listen(hero,'touchend',e=>{
    if(!touch)return;
    const dx=e.changedTouches[0].clientX-touch[0],dy=e.changedTouches[0].clientY-touch[1];
    if(Math.abs(dx)>55 && Math.abs(dx)>2*Math.abs(dy))jump((index+(dx>0?3:1))%4);
    touch=null;
  },{passive:true});
  const panorama=$('#panorama');
  listen(window,'scroll',()=>scrolled(),{passive:true});
  listen(window,'resize',resize);
  listen(document,'visibilitychange',()=>{last=0;request()});
  listen(panorama,'close',request);
  resize();
  if(initialScene!==-1 && scrollY<1)jump(initialScene,true);
  hero.classList.add('encuadrada');
  // La foto vertical puede cambiar de fuente durante la carga al rotar el celular.
  async function decodeLayer(img){
    const src=img.currentSrc;
    try{await img.decode()}catch(error){
      if(img.currentSrc!==src)await img.decode();
      else throw error;
    }
  }
  Promise.all($$('#cine img').map(decodeLayer)).then(()=>{
    if(abort.signal.aborted)return;
    ready=true;
    hero.classList.add('ready');
    introTimer=window.setTimeout(()=>hero.classList.add('intro-done'),1700);
  }).catch(()=>{
    if(abort.signal.aborted)return;
    clearTimeout(scrollTimer);
    current=aim=stops[0];
    render(current);
    $('#poster').hidden=false;
    hero.classList.add('poster-only');
    stage.style.height='var(--screen)';
    resize();
  });

  const photo=$('.full-image',panorama);
  const viewport=$('.panorama-scroll',panorama);
  const zoomLabel=$('.enlarge',panorama);
  function zoomPhoto(large,x=.65,y=.58){
    photo.setAttribute('aria-pressed',String(large));
    photo.setAttribute('aria-label',large?'Ver imagen completa':'Acercar imagen');
    zoomLabel.textContent=large?'Ver completa':'Ampliar';
    viewport.scrollLeft=large?photo.offsetWidth*x-viewport.clientWidth/2:0;
    viewport.scrollTop=large?photo.offsetHeight*y-viewport.clientHeight/2:0;
  }
  const fotos=[
    ['flota','Vista panorámica','Hilux, SW4 GR Sport y Peugeot 208 frente a la playa iluminada',1672,941],
    ['playa','Playa de vehículos','Vista entre las filas de vehículos al anochecer',1672,941],
    ['frente','Toyota SW4 GR Sport','Primer plano de la parrilla de la Toyota SW4 GR Sport',1672,941],
    ['agencia-pickups','AutoSporting · Av. Roca 116','Ranger Raptor, F-150 Raptor, nueva Hilux y SW4 GR Sport en la entrada de AutoSporting',1961,802]
  ];
  let currentPhoto=0;
  const strip=$('.miniaturas',panorama);
  function showPhoto(id){
    currentPhoto=(id+fotos.length)%fotos.length;
    const [file,label,description,width,height]=fotos[currentPhoto];
    const full=$('img',photo);
    full.width=width;
    full.height=height;
    full.alt=description;
    full.src='/portada/imagenes/'+file+'.webp';
    panorama.style.setProperty('--ratio',String(width/height));
    $('#foto-titulo').textContent=label;
    Array.from(strip.children).forEach((button,i)=>{
      if(i===currentPhoto)button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    });
    zoomPhoto(false);
  }
  function loadStrip(){
    if(strip.children.length)return;
    fotos.forEach(([file,label],i)=>{
      const item=document.createElement('button');
      item.type='button';
      item.setAttribute('aria-label',label);
      item.title=label;
      const image=document.createElement('img');
      image.src='/portada/imagenes/'+file+'.webp';
      image.alt='';
      item.append(image);
      listen(item,'click',()=>showPhoto(i));
      strip.append(item);
    });
  }
  listen($('#expand'),'click',()=>{
    const key=$$('.planos button').findIndex(b=>b.hasAttribute('aria-current'));
    loadStrip();
    showPhoto(Math.max(0,key));
    panorama.showModal();
  });
  listen($('.panorama-tools button'),'click',()=>panorama.close());
  listen(panorama,'click',e=>{if(e.target===panorama)panorama.close()});
  listen(zoomLabel,'click',()=>zoomPhoto(photo.getAttribute('aria-pressed')==='false'));
  listen(photo,'click',e=>{
    const box=photo.getBoundingClientRect();
    const wantsZoom=photo.getAttribute('aria-pressed')==='false';
    if(e.detail===0) zoomPhoto(wantsZoom);
    else zoomPhoto(wantsZoom,(e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height);
  });
  listen(panorama,'keydown',e=>{
    if(e.key!=='ArrowLeft' && e.key!=='ArrowRight')return;
    e.preventDefault();
    const direction=e.key==='ArrowRight'?1:-1;
    if(photo.getAttribute('aria-pressed')==='true' && !strip.contains(e.target)){
      viewport.scrollBy({left:direction*viewport.clientWidth*.45,behavior:reduced.matches?'instant':'smooth'});
      return;
    }
    showPhoto(currentPhoto+direction);
    if(strip.contains(e.target))strip.children[currentPhoto].focus({preventScroll:true});
  });
  let startPhoto;
  listen(viewport,'touchstart',e=>{
    startPhoto=e.touches.length===1 && photo.getAttribute('aria-pressed')==='false'?e.touches[0]:null;
  },{passive:true});
  listen(viewport,'touchcancel',()=>{startPhoto=null},{passive:true});
  listen(viewport,'touchend',e=>{
    if(!startPhoto)return;
    const dx=e.changedTouches[0].clientX-startPhoto.clientX;
    const dy=e.changedTouches[0].clientY-startPhoto.clientY;
    if(Math.abs(dx)>40 && Math.abs(dx)>2*Math.abs(dy))showPhoto(currentPhoto+(dx<0?1:-1));
    startPhoto=null;
  },{passive:true});

  return () => {
    abort.abort();
    cancelAnimationFrame(raf);
    clearTimeout(scrollTimer);
    clearTimeout(introTimer);
    if (panorama.open) panorama.close();
    group.replaceChildren();
    strip.replaceChildren();
    hero.classList.remove('encuadrada','ready','intro-done','poster-only');
    stage.style.removeProperty('height');
  };
}
