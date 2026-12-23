"use client";

import { useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import styles from './CategoryNav.module.css';

const categories = [
  { id: 'SUV', label: 'SUVs', photo: '/portada/imagenes/galeria-suv.webp' },
  { id: 'Pickup', label: 'Pickups', photo: '/portada/imagenes/galeria-pickup.webp' },
  { id: 'Sedan', label: 'Sedanes', photo: '/portada/imagenes/galeria-sedan.webp' },
  { id: 'Hatchback', label: 'Hatchbacks', photo: '/portada/imagenes/galeria-hatch.webp' },
];

// Mismos criterios que el filtro "type" de Catalog, incluida la condición de 0 km.
function countByStyle(cars) {
  if (!cars?.length) return null;
  const counts = { '0km': 0 };
  for (const { id } of categories) counts[id] = 0;
  for (const car of cars) {
    if (car.condition === '0km' || car.km === 0 || car.condition === 'Nuevo') {
      counts['0km']++;
    }
    const types = [car.computedType, car.vehicleType, car.type, car.category]
      .map(value => typeof value === 'string' ? value.toLowerCase() : '');
    for (const { id } of categories) {
      if (types.includes(id.toLowerCase())) counts[id]++;
    }
  }
  return counts;
}

export default function CategoryNav({ cars }) {
  const counts = useMemo(() => countByStyle(cars), [cars]);
  return (
    <section id="estilos" className={`category-nav container ${styles.section}`} aria-labelledby="estilos-titulo">
      <div className={styles.heading}>
        <h2 id="estilos-titulo">Explorá por estilo</h2>
        <Link href="/catalogo?type=0km" className={styles.zeroKm}>
          Ver 0 km
          {counts && <span className={styles.count}>({counts['0km']})</span>}
        </Link>
      </div>
      <div className={styles.grid}>
        {categories.map(({ id, label, photo }) => (
          <Link key={id} href={`/catalogo?type=${id}`} className={styles.card}>
            <Image src={photo} alt="" width={766} height={510} unoptimized className={styles.photo} />
            <span className={styles.caption}>
              <span className={styles.label}>{label}</span>
              {counts && <span className={styles.count}>({counts[id]})</span>}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
