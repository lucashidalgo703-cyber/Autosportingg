import React, { useEffect, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import AutoScroll from 'embla-carousel-auto-scroll';
import CarCard from './CarCard';
import { CAROUSEL_IMAGE_SIZES } from '../lib/vehicleImageSizes';

const CarCarousel = ({ cars }) => {
    const [autoScroll] = useState(() => AutoScroll({
        playOnInit: false,
        speed: 1.2,
        direction: 'forward',
        stopOnInteraction: false,
        stopOnMouseEnter: false,
        startDelay: 0
    }));
    const [emblaRef, emblaApi] = useEmblaCarousel({
        loop: true,
        align: 'start',
        skipSnaps: true,
        dragFree: true
    }, [autoScroll]);

    useEffect(() => {
        if (!emblaApi) return;

        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const track = emblaApi.containerNode();
        let inView = !('IntersectionObserver' in window);
        const canPlay = () => inView && !document.hidden && !reducedMotion.matches
            && emblaApi.scrollSnapList().length > 1;
        const syncPlayback = () => {
            const playing = canPlay();
            // Composite the moving track once instead of repainting sharpened photos every frame.
            track.style.willChange = playing ? 'transform' : '';
            if (playing) autoScroll.play();
            else autoScroll.stop();
        };
        // Embla can restart itself after a drag or focus change. Its play
        // event fires before the timer is armed, so stop it after that call.
        const checkRestart = () => {
            if (!canPlay()) queueMicrotask(() => {
                if (!canPlay()) autoScroll.stop();
            });
        };
        const observer = inView ? null : new IntersectionObserver(entries => {
            inView = entries[entries.length - 1].isIntersecting;
            syncPlayback();
        });
        observer?.observe(emblaApi.rootNode());
        emblaApi.on('reInit', syncPlayback);
        emblaApi.on('autoScroll:play', checkRestart);
        document.addEventListener('visibilitychange', syncPlayback);
        reducedMotion.addEventListener('change', syncPlayback);
        syncPlayback();

        return () => {
            observer?.disconnect();
            track.style.willChange = '';
            emblaApi.off('reInit', syncPlayback);
            emblaApi.off('autoScroll:play', checkRestart);
            document.removeEventListener('visibilitychange', syncPlayback);
            reducedMotion.removeEventListener('change', syncPlayback);
            autoScroll.stop();
        };
    }, [emblaApi, autoScroll]);

    // At the widest breakpoint five 30% slides already cover the viewport
    // with a full slide to spare for Embla's loop.
    const displayCars = cars.length < 5 ? [...cars, ...cars] : cars;

    return (
        <div className="relative group">
            {/* Carousel Container */}
            <div className="overflow-hidden" ref={emblaRef}>
                <div className="flex touch-pan-y" style={{ marginLeft: '-2rem' }}>
                    {displayCars.map((car, index) => (
                        <div className="min-w-0 carousel-item" key={`${car._id || car.id}-${index}`}>
                            <CarCard car={car} sizes={CAROUSEL_IMAGE_SIZES} />
                        </div>
                    ))}
                </div>
            </div>

            {/* Removed mobile controls as requested */}

            <style>{`
                .carousel-item {
                    flex: 0 0 85%;
                    padding-left: 1rem;
                }



                @media (min-width: 480px) {
                    .carousel-item {
                        flex: 0 0 70%;
                        padding-left: 1.25rem;
                    }
                }
                @media (min-width: 768px) {
                    .carousel-item {
                        flex: 0 0 45%;
                        padding-left: 1.5rem;
                    }
                }
                @media (min-width: 1024px) {
                    .carousel-item {
                        flex: 0 0 30%;
                        padding-left: 2rem;
                    }
                }
            `}</style>
        </div>
    );
};

export default CarCarousel;
