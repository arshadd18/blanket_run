import { useState } from "react";
import { claimService } from "../../services/index.js";
import { useLive } from "../../hooks/useLive.js";
import PlacesMap from "../map/PlacesMap.jsx";

export default function LiveTrip({ claim, shelter }) {
    const [show, setShow] = useState(false);
    const { data, error } = useLive(() => claimService.track(claim.claimId), {
        deps: [claim.claimId], pollMs: 10000, onlinePollMs: 30000,
    });
    if (error || !data?.live) return <span className="text-muted"> · Live location unavailable</span>;
    return (
        <div className="w-full text-sm">
            {data.kmToShelter} km to shelter · about {data.etaMin} min
            <button className="ml-2 font-bold underline" aria-expanded={show} onClick={() => setShow(!show)}>
                {show ? "Hide map" : "Show map"}
            </button>
            {show && <PlacesMap points={[
                { id: "trip", kind: "volunteer", label: "Volunteer", lat: data.lat, lng: data.lng },
                { id: "destination", kind: "shelter", label: "Shelter", lat: shelter?.lat, lng: shelter?.lng },
            ]} />}
        </div>
    );
}
