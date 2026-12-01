import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APILoadingStatus,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Loader2, Map as MapIcon, Navigation, RefreshCw } from 'lucide-react';
import { formatTrajetDurationFR } from '../data/hse2026Data';
import {
  GOOGLE_MAPS_ATTRIBUTION_ID,
  isGmpQuotaError,
  normalizeMadagascarPlace,
  triggerGmpQuotaExceeded,
} from '../utils/googleMaps';

export interface ComputedRouteMetrics {
  distanceKm: number;
  durationHours: number;
  distanceText: string;
  durationText: string;
  originQuery: string;
  destinationQuery: string;
  route: google.maps.routes.Route;
}

interface RouteOverlayProps {
  route: google.maps.routes.Route;
}

const RouteMapOverlay: React.FC<RouteOverlayProps> = ({ route }) => {
  const map = useMap();
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!map) return;

    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    const polylines = route.createPolylines();
    polylines.forEach((p) => {
      p.setOptions({
        strokeColor: '#2F66E8',
        strokeOpacity: 0.92,
        strokeWeight: 5,
      });
      p.setMap(map);
    });
    polylinesRef.current = polylines;

    if (route.viewport) {
      map.fitBounds(route.viewport, 32);
    }

    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, route]);

  const startCoord =
    route.path && route.path.length > 0
      ? { lat: route.path[0].lat, lng: route.path[0].lng }
      : null;
  const endCoord =
    route.path && route.path.length > 1
      ? {
          lat: route.path[route.path.length - 1].lat,
          lng: route.path[route.path.length - 1].lng,
        }
      : null;

  return (
    <>
      {startCoord && (
        <AdvancedMarker position={startCoord} title="Départ">
          <Pin background="#003B82" borderColor="#FFFFFF" glyphColor="#FFD100" glyphText="A" />
        </AdvancedMarker>
      )}
      {endCoord && (
        <AdvancedMarker position={endCoord} title="Arrivée">
          <Pin background="#16794B" borderColor="#FFFFFF" glyphColor="#FFFFFF" glyphText="B" />
        </AdvancedMarker>
      )}
    </>
  );
};

interface GoogleMapsRoutePanelProps {
  origin: string;
  destination: string;
  autoEnabled: boolean;
  onToggleAuto: (next: boolean) => void;
  skipInitialAuto: boolean;
  onRouteComputed: (metrics: {
    distanceKm: number;
    durationHours: number;
    distanceText: string;
    durationText: string;
  }) => void;
  variant?: 'trajet' | 'formation';
}

export const GoogleMapsRoutePanel: React.FC<GoogleMapsRoutePanelProps> = ({
  origin,
  destination,
  autoEnabled,
  onToggleAuto,
  skipInitialAuto,
  onRouteComputed,
  variant = 'trajet',
}) => {
  const routesLib = useMapsLibrary('routes');
  const apiStatus = useApiLoadingStatus();

  const cacheRef = useRef<Record<string, ComputedRouteMetrics>>({});
  const skipInitialRef = useRef<boolean>(skipInitialAuto);
  const initialPairRef = useRef<string>(
    `${normalizeMadagascarPlace(origin)}:::${normalizeMadagascarPlace(destination)}`,
  );
  const onRouteComputedRef = useRef(onRouteComputed);
  onRouteComputedRef.current = onRouteComputed;

  const [isComputing, setIsComputing] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<ComputedRouteMetrics | null>(null);
  const [showMap, setShowMap] = useState(false);

  const computeWithGoogleMaps = useCallback(
    async (rawOrigin: string, rawDestination: string) => {
      const originQuery = normalizeMadagascarPlace(rawOrigin);
      const destinationQuery = normalizeMadagascarPlace(rawDestination);

      if (!originQuery || !destinationQuery) {
        setStatusError('Veuillez indiquer un lieu de départ et une destination.');
        return;
      }

      if (originQuery.toLowerCase() === destinationQuery.toLowerCase()) {
        setLastResult(null);
        setStatusError(null);
        onRouteComputedRef.current({
          distanceKm: 0,
          durationHours: 0,
          distanceText: '0 km',
          durationText: '0 min',
        });
        return;
      }

      const cacheKey = `${originQuery.toLowerCase()}:::${destinationQuery.toLowerCase()}`;
      const cached = cacheRef.current[cacheKey];
      if (cached) {
        setStatusError(null);
        setLastResult(cached);
        onRouteComputedRef.current({
          distanceKm: cached.distanceKm,
          durationHours: cached.durationHours,
          distanceText: cached.distanceText,
          durationText: cached.durationText,
        });
        return;
      }

      if (!routesLib) {
        return;
      }

      setIsComputing(true);
      setStatusError(null);

      try {
        const request: google.maps.routes.ComputeRoutesRequest = {
          origin: originQuery,
          destination: destinationQuery,
          travelMode: 'DRIVING',
          routingPreference: 'TRAFFIC_UNAWARE',
          language: 'fr',
          region: 'MG',
          fields: ['distanceMeters', 'durationMillis', 'path', 'viewport', 'localizedValues'],
        };

        const response = await routesLib.Route.computeRoutes(request);
        const primaryRoute = response.routes?.[0];

        if (!primaryRoute) {
          setLastResult(null);
          setStatusError(
            `Aucun itinéraire routier trouvé entre « ${rawOrigin} » et « ${rawDestination} ».`,
          );
          return;
        }

        const distanceMeters = primaryRoute.distanceMeters ?? 0;
        const durationMillis = primaryRoute.durationMillis ?? 0;
        const distanceKm = Math.max(1, Math.round(distanceMeters / 1000));
        const durationHours = Math.max(
          0.5,
          Math.round((durationMillis / 3_600_000) * 10) / 10,
        );

        const metrics: ComputedRouteMetrics = {
          distanceKm,
          durationHours,
          distanceText: primaryRoute.localizedValues?.distance ?? `${distanceKm} km`,
          durationText:
            primaryRoute.localizedValues?.duration ?? formatTrajetDurationFR(durationHours),
          originQuery,
          destinationQuery,
          route: primaryRoute,
        };

        cacheRef.current[cacheKey] = metrics;
        setLastResult(metrics);
        onRouteComputedRef.current({
          distanceKm: metrics.distanceKm,
          durationHours: metrics.durationHours,
          distanceText: metrics.distanceText,
          durationText: metrics.durationText,
        });
      } catch (err) {
        if (isGmpQuotaError(err)) {
          triggerGmpQuotaExceeded();
          setStatusError('Quota Google Maps atteint. Saisie manuelle toujours disponible.');
        } else {
          setStatusError(
            'Impossible de calculer ce trajet via Google Maps. Vérifiez les noms de villes ou saisissez manuellement.',
          );
        }
      } finally {
        setIsComputing(false);
      }
    },
    [routesLib],
  );

  // Automatic debounced calculation when origin or destination changes
  useEffect(() => {
    if (!autoEnabled || !routesLib) return;
    const originQuery = normalizeMadagascarPlace(origin);
    const destQuery = normalizeMadagascarPlace(destination);
    if (!originQuery || !destQuery) return;

    const currentPair = `${originQuery}:::${destQuery}`;
    if (skipInitialRef.current && currentPair === initialPairRef.current) {
      return;
    }
    skipInitialRef.current = false;

    const cacheKey = currentPair.toLowerCase();
    if (cacheRef.current[cacheKey]) {
      const cached = cacheRef.current[cacheKey];
      setStatusError(null);
      setLastResult(cached);
      onRouteComputedRef.current({
        distanceKm: cached.distanceKm,
        durationHours: cached.durationHours,
        distanceText: cached.distanceText,
        durationText: cached.durationText,
      });
      return;
    }

    const timer = window.setTimeout(() => {
      void computeWithGoogleMaps(origin, destination);
    }, 650);

    return () => window.clearTimeout(timer);
  }, [origin, destination, autoEnabled, routesLib, computeWithGoogleMaps]);

  const isFailed =
    apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE;

  const borderTone =
    variant === 'trajet' ? 'border-blue-200 bg-white/90' : 'border-slate-200 bg-[#F4F7FC]';

  return (
    <div className={`rounded-lg border px-3 py-2.5 space-y-2.5 ${borderTone}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              skipInitialRef.current = false;
              void computeWithGoogleMaps(origin, destination);
            }}
            disabled={isComputing || !routesLib || isFailed || !origin.trim() || !destination.trim()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[#2F66E8] text-white hover:bg-[#1E50C9] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
          >
            {isComputing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Navigation className="w-3.5 h-3.5" />
            )}
            {isComputing ? 'Calcul Google Maps...' : 'Calculer via Google Maps'}
          </button>

          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoEnabled}
              onChange={(e) => onToggleAuto(e.target.checked)}
              className="rounded border-slate-300 text-[#2F66E8] focus:ring-[#2F66E8]"
            />
            Calcul auto
          </label>
        </div>

        {lastResult && (
          <button
            type="button"
            onClick={() => setShowMap((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1F4999] bg-[#EFF4FF] border border-[#C7D7FE] rounded-md hover:bg-[#DFE9FF] transition-colors"
          >
            <MapIcon className="w-3 h-3" />
            {showMap ? 'Masquer la carte' : 'Voir le trajet sur la carte'}
          </button>
        )}
      </div>

      {isFailed && (
        <p className="text-[11px] text-amber-800">
          Le service Google Maps n’a pas pu être initialisé. Vous pouvez saisir la distance et la durée manuellement.
        </p>
      )}

      {statusError && !isFailed && <p className="text-[11px] text-amber-800">{statusError}</p>}

      {lastResult && !statusError && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#0F295C]">
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
            <RefreshCw className="w-3 h-3" />
            Google Maps :
          </span>
          <span className="font-mono font-bold">
            {lastResult.distanceKm} km · {formatTrajetDurationFR(lastResult.durationHours)}
          </span>
          <span className="text-slate-500">
            ({lastResult.originQuery.replace(/, Madagascar$/i, '')} →{' '}
            {lastResult.destinationQuery.replace(/, Madagascar$/i, '')} · estimé {lastResult.durationText})
          </span>
        </div>
      )}

      {showMap && lastResult && !isFailed && (
        <div className="h-[220px] w-full rounded-lg overflow-hidden border border-blue-200">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: -18.8792, lng: 47.5079 }}
            defaultZoom={6}
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={false}
            mapTypeControl={false}
            internalUsageAttributionIds={[GOOGLE_MAPS_ATTRIBUTION_ID]}
            style={{ width: '100%', height: '100%' }}
          >
            <RouteMapOverlay route={lastResult.route} />
          </GoogleMap>
        </div>
      )}
    </div>
  );
};

interface LegGoogleMapsButtonProps {
  origin: string;
  destination: string;
  onComputed: (durationHours: number) => void;
}

export const LegGoogleMapsButton: React.FC<LegGoogleMapsButtonProps> = ({
  origin,
  destination,
  onComputed,
}) => {
  const routesLib = useMapsLibrary('routes');
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    const o = normalizeMadagascarPlace(origin);
    const d = normalizeMadagascarPlace(destination);
    if (!routesLib || !o || !d) return;

    setLoading(true);
    try {
      const response = await routesLib.Route.computeRoutes({
        origin: o,
        destination: d,
        travelMode: 'DRIVING',
        routingPreference: 'TRAFFIC_UNAWARE',
        language: 'fr',
        region: 'MG',
        fields: ['distanceMeters', 'durationMillis'],
      });
      const route = response.routes?.[0];
      if (route?.durationMillis) {
        const hours = Math.max(0.5, Math.round((route.durationMillis / 3_600_000) * 10) / 10);
        onComputed(hours);
      }
    } catch (err) {
      if (isGmpQuotaError(err)) {
        triggerGmpQuotaExceeded();
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={loading || !routesLib || !origin.trim() || !destination.trim()}
      className="px-1.5 py-1 text-[10px] font-semibold text-[#1F4999] bg-[#EFF4FF] border border-[#C7D7FE] rounded hover:bg-[#DFE9FF] disabled:opacity-40 whitespace-nowrap"
      title="Calculer la durée de cette étape via Google Maps"
    >
      {loading ? '...' : 'GMaps'}
    </button>
  );
};
