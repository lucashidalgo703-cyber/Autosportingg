"use client";

import Link from 'next/link';
import Image from 'next/image';
import styles from './CategoryNav.module.css';

const categories = [
  { id: 'SUV', label: 'SUVs', photo: '/portada/imagenes/galeria-suv.webp' },
  { id: 'Pickup', label: 'Pickups', photo: '/portada/imagenes/galeria-pickup.webp' },
  { id: 'Sedan', label: 'Sedanes', photo: '/portada/imagenes/galeria-sedan.webp' },
  { id: 'Hatchback', label: 'Hatchbacks', photo: '/portada/imagenes/galeria-hatch.webp' },
];

export default function CategoryNav() {
  return (
    <section id="estilos" className={`category-nav container ${styles.section}`} aria-labelledby="estilos-titulo">
      <div className={styles.heading}>
        <h2 id="estilos-titulo">Explorá por estilo</h2>
        <Link href="/catalogo?type=0km" className={styles.zeroKm}>
          Ver 0 km
        </Link>
      </div>
      <div className={styles.grid}>
        {categories.map(({ id, label, photo }) => (
          <Link key={id} href={`/catalogo?type=${id}`} className={styles.card}>
            <Image src={photo} alt="" width={766} height={510} unoptimized className={styles.photo} />
            <span className={styles.caption}>
              <span className={styles.label}>{label}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
