"use client";
import React, { createContext, useState, useEffect, useContext } from 'react';
import toast from 'react-hot-toast';

const FavoritesContext = createContext();

export const FavoritesProvider = ({ children }) => {
    // Render the same empty badge on the server and during hydration.
    const [storedFavorites, setFavorites] = useState(null);
    const favorites = storedFavorites ?? [];
    useEffect(() => {
        try {
            const saved = JSON.parse(window.localStorage.getItem('autosporting_favorites') || '[]');
            setFavorites(Array.isArray(saved) ? saved : []);
        } catch (error) {
            console.error("Error loading favorites:", error);
        }
    }, []);

    useEffect(() => {
        if (storedFavorites === null) return;
        try {
            localStorage.setItem('autosporting_favorites', JSON.stringify(storedFavorites));
        } catch (error) {
            console.error("Error saving favorites:", error);
        }
    }, [storedFavorites]);

    const toggleFavorite = (id) => {
        if (!id) return;
        const stringId = id.toString();
        setFavorites(previous => {
            const prev = previous ?? [];
            if (prev.includes(stringId)) {
                toast.success('Eliminado de favoritos');
                return prev.filter(fId => fId !== stringId);
            } else {
                toast.success('Agregado a favoritos');
                return [...prev, stringId];
            }
        });
    };

    const isFavorite = (id) => {
        if (!id) return false;
        return favorites.includes(id.toString());
    };

    return (
        <FavoritesContext.Provider value={{ favorites, toggleFavorite, isFavorite }}>
            {children}
        </FavoritesContext.Provider>
    );
};

export const useFavorites = () => useContext(FavoritesContext);
