"use client";

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import Form from 'next/form';
import { LayoutGrid, MapPin, Maximize, Pause, Play, Search, Tag, X } from 'lucide-react';
import { mountTour } from './homeTour';
import './HomeTour.css';

export default function Hero() {
  const scope = useRef(null);
  useEffect(() => mountTour(scope.current), []);

  return (
    <div className="as-tour" ref={scope}>
      <section aria-label="Recorrido de AutoSporting" id="recorrido">
        <div className="hero">
          <div id="cine" aria-hidden="true">
            <div id="pelicula">
              <div id="patio">
                <div className="set" id="fondo"><img src="/portada/imagenes/playa.webp" alt="" width="1672" height="941" fetchPriority="high" /></div>
                <div className="set" id="fila-izq"></div>
                <div className="set" id="fila-der"></div>
                <div className="set" id="piso"></div>
                <div id="coches"></div>
              </div>
              <div id="retroceso">
                <div id="exterior"><img src="/portada/imagenes/agencia-pickups-vertical.webp" width="941" height="1672" alt="" /></div>
                <div id="local"><img src="/portada/imagenes/agencia-pickups.webp" width="1961" height="802" alt="" /></div>
                <div id="asfalto"></div>
                <div id="contacto-suelo"></div>
                <div id="sw4-cuerpo"></div>
                <div id="sw4-frente"></div>
              </div>
              <div className="set" id="detalle">
                <img src="/portada/imagenes/frente.webp" width="1672" height="941" alt="" />
                <div id="cromo"></div>
              </div>
            </div>
            <img id="poster" width="1672" height="941" src="/portada/imagenes/flota.webp" alt="" fetchPriority="high" />
            <div className="sombras"></div>
          </div>
          <div className="titulos">
            <div className="toma primera">
              <div className="sup"><MapPin aria-hidden="true" />Comodoro Rivadavia</div>
              <h1 id="titulo">Tu próximo auto</h1>
            </div>
            <div className="toma segunda" aria-hidden="true">
              <div className="sup">AutoSporting</div>
              <p>Usados y 0 km</p>
            </div>
            <div className="toma tercera" aria-hidden="true">
              <div className="sup">Toyota SW4 GR Sport</div>
              <p>Cada detalle cuenta</p>
            </div>
            <div className="toma cuarta" aria-hidden="true">
              <div className="sup">
                <a className="mapa" href="https://www.google.com/maps/search/?api=1&amp;query=AutoSporting+Av.+Roca+116+Comodoro+Rivadavia+Argentina" target="_blank" rel="noopener" tabIndex="-1" aria-label="Cómo llegar a AutoSporting, Av. Roca 116, Comodoro Rivadavia. Abrir en Google Maps">
                  <MapPin aria-hidden="true" />Av. Roca 116<span>Cómo llegar</span>
                </a>
              </div>
              <p>Vení a conocernos</p>
            </div>
          </div>
          <div className="quick">
            <Link className="primary" href="/catalogo"><LayoutGrid aria-hidden="true" />Ver catálogo</Link>
            <Link className="secondary" href="/cotizar"><Tag aria-hidden="true" />Cotizar mi usado</Link>
          </div>
          <div className="deck">
            <button type="button" id="recorrer" aria-label="Avanzar al siguiente plano">
              <svg className="mouse" viewBox="0 0 24 34"><rect x="2.5" y="1.5" width="19" height="31" rx="9.5"/><path d="M12 9v5"/></svg>
              <span>Deslizá para explorar</span>
            </button>
            <div className="controles">
              <div className="planos" role="group" aria-label="Escenas de la portada">
                <button type="button" aria-label="Vista panorámica" title="Vista panorámica" aria-current="step"><i></i></button>
                <button type="button" aria-label="Recorrer la playa" title="Recorrer la playa"><i></i></button>
                <button type="button" aria-label="Frente de la SW4" title="Frente de la SW4"><i></i></button>
                <button type="button" aria-label="La agencia" title="La agencia"><i></i></button>
              </div>
              <button type="button" aria-label="Pausar recorrido" id="motion" className="icon-btn" title="Pausar recorrido"><Pause aria-hidden="true" /><Play aria-hidden="true" /></button>
              <button type="button" id="expand" className="icon-btn" aria-label="Ver imagen completa" title="Ver imagen completa" aria-haspopup="dialog"><Maximize aria-hidden="true" /></button>
            </div>
          </div>
        </div>
      </section>

      <Form className="search" id="busqueda" role="search" action="/catalogo">
        <label className="search-field">
          <Search aria-hidden="true" />
          <input type="search" name="search" placeholder="Buscar por marca o modelo…"
            aria-label="Buscar por marca o modelo" autoComplete="off" maxLength={70} />
        </label>
        <button className="primary" type="submit">Buscar</button>
      </Form>

      <dialog id="panorama" aria-label="Portada completa de AutoSporting">
        <div className="panorama-wrap">
          <div className="panorama-tools">
            <span id="foto-titulo" aria-live="polite">AutoSporting</span>
            <button type="button" className="icon-btn" aria-label="Cerrar portada"><X aria-hidden="true" /></button>
          </div>
          <div className="panorama-scroll">
            <button type="button" className="full-image" aria-label="Acercar imagen" aria-pressed="false"><img alt="" width="1672" height="941" draggable="false" /></button>
          </div>
          <div className="panorama-footer">
            <div className="miniaturas" role="group" aria-label="Fotos del recorrido"></div>
            <button type="button" className="enlarge">Ampliar</button>
          </div>
          <p className="foto-aviso">Imágenes ilustrativas</p>
        </div>
      </dialog>
    </div>
  );
}
