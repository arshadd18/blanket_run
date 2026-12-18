import { useEffect, useState } from "react";
import { placeService } from "../services/index.js";

let cache = null;

// { prov_1: { name, lat, lng, role }, ... } so screens can show names instead of ids
export function usePlaces() {
    const [places, setPlaces] = useState(cache || {});

    useEffect(() => {
        // Refresh saved locations on each dashboard visit, including after editing a pin.
        placeService
            .list()
            .then((list) => {
                cache = Object.fromEntries(list.map((place) => [place.userId, place]));
                setPlaces(cache);
            })
            .catch(() => {});
    }, []);

    return places;
}

export const placeName = (places, id) => places[id]?.name || id;
