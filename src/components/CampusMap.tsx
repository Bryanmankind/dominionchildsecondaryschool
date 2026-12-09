import { useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { MapPin } from 'lucide-react';

interface CampusMapProps {
  schoolName: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
}

function CampusMarkerWithInfo({ schoolName, address, phone, lat, lng }: CampusMapProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat, lng }}
        onClick={() => setInfoOpen((prev) => !prev)}
        title={schoolName}
      >
        <Pin background="#0F2447" borderColor="#8C6229" glyphColor="#FBF9F5" scale={1.15} />
      </AdvancedMarker>
      {infoOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={() => setInfoOpen(false)}>
          <div className="p-1 text-stone-900">
            <p className="font-semibold text-sm text-[#0F2447]">{schoolName}</p>
            <p className="text-xs text-stone-600 mt-1 leading-relaxed">{address}</p>
            <p className="text-xs text-stone-700 font-medium mt-1">{phone}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export default function CampusMap(props: CampusMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!apiKey) {
    return (
      <div className="h-[380px] w-full rounded-lg border border-stone-200 bg-[#F3EFE7] flex flex-col items-center justify-center p-6 text-center">
        <MapPin className="w-8 h-8 text-[#0F2447] mb-3" />
        <p className="font-medium text-stone-900">{props.schoolName}</p>
        <p className="text-sm text-stone-600 mt-1 max-w-md">{props.address}</p>
      </div>
    );
  }

  return (
    <div className="h-[380px] w-full rounded-lg overflow-hidden border border-stone-200 bg-stone-100">
      <APIProvider apiKey={apiKey} libraries={['marker']}>
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={{ lat: props.lat, lng: props.lng }}
          defaultZoom={15}
          gestureHandling="cooperative"
          disableDefaultUI={false}
          style={{ width: '100%', height: '100%' }}
        >
          <CampusMarkerWithInfo {...props} />
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
