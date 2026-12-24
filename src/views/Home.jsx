"use client";
import Hero from '../components/Hero';
import CarCarousel from '../components/CarCarousel';
import CategoryNav from '../components/CategoryNav';
import Warranty from '../components/Warranty';
import Link from 'next/link';
import { useCars } from '../hooks/useCars';
import { motion } from 'framer-motion';
import { trackEvent } from '../lib/analytics';
import { useEffect } from 'react';

const sectionVariants = {
  hidden: { opacity: 0, y: 40 },
  visible: {
    opacity: 1, y: 0,
    transition: { duration: 0.6, ease: "easeOut" }
  }
};

const Home = () => {
  const { cars, loading } = useCars();

  useEffect(() => {
    trackEvent('view_home');
  }, []);

  const featuredCars = cars.filter(car => car.featured || car.year > 2020).slice(0, 8);

  return (
    <main id="main-content" className="home-container">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [{
              "@type": "Question",
              "name": "¿Toman autos usados en parte de pago?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "Sí, tomamos tu auto usado en parte de pago previa inspección y tasación en nuestro local."
              }
            }, {
              "@type": "Question",
              "name": "¿Ofrecen financiación?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "Sí, contamos con financiación propia y crédito prendario bancario con cuotas fijas."
              }
            }]
          })
        }}
      />
      {/* 1. Hero */}
      <Hero />

      {/* 2. Categorías */}
      <CategoryNav />

      {/* 3. Vehículos Destacados */}
      <motion.section
        className="featured container section-padding"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.1 }}
        variants={sectionVariants}
      >
        <div className="section-header mb-8">
          <h2 className="text-3xl font-bold border-l-4 border-[var(--c-accent-red)] pl-4 text-[var(--c-ivory)]">Vehículos Destacados</h2>
          <Link href="/catalogo" className="view-all-link">Ver todo el catálogo →</Link>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          viewport={{ once: true, amount: 0.1 }}
          className="mt-8"
        >
          <CarCarousel cars={featuredCars} />
        </motion.div>
      </motion.section>

      <Warranty />

      <style>{`
        .section-padding {
          padding-top: 5rem;
          padding-bottom: 5rem;
        }
        
        .section-header {
          display: flex;
          justify-content: space-between;
          align-items: end;
          margin-bottom: 3rem;
        }

        .section-header h2 {
          font-family: var(--font-title);
          font-size: 2.5rem;
          font-weight: 700;
        }

        .view-all-link {
          background-color: var(--c-graphite);
          color: var(--c-ivory);
          font-weight: 700;
          font-size: 0.9rem;
          text-transform: uppercase;
          letter-spacing: 0.1em;
          padding: 0.75rem 1.5rem;
          border-radius: 50px;
          transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
          box-shadow: var(--shadow-sm);
          display: inline-flex;
          align-items: center;
          border: var(--border-thin);
        }

        .view-all-link:hover {
          background-color: var(--c-graphite-light);
          border-color: var(--c-accent-red);
          transform: translateY(-3px) scale(1.05);
          box-shadow: var(--shadow-md);
        }

        @media (max-width: 768px) {
          .section-header { flex-direction: column; align-items: start; gap: 1rem; }
          .section-header h2 { font-size: 2rem; }
        }
      `}</style>
    </main>
  );
};

export default Home;
