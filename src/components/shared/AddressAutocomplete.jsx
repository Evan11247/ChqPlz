import React, { useState, useEffect, useRef } from 'react';
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MapPin, Loader2, Navigation, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function AddressAutocomplete({ 
  value, 
  onChange, 
  onAddressSelect, 
  disabled, 
  placeholder = "Start typing an address...",
  borderColor = "border-gray-300",
  focusBorderColor = "focus:border-blue-500"
}) {
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);
  const [autocomplete, setAutocomplete] = useState(null);
  const [apiStatus, setApiStatus] = useState('checking');
  const inputRef = useRef(null);

  // Wait for Google Maps API with comprehensive diagnostics
  useEffect(() => {
    const checkAPIStatus = async () => {
      console.log('🔍 AddressAutocomplete: Checking Maps API status...');
      
      // Check for immediate error states
      if (window.__mapsError === 'load_failed' || window.__mapsError === 'script_error') {
        console.error('❌ AddressAutocomplete: Maps API error detected:', window.__mapsError);
        setApiStatus('error');
        return;
      }
      
      if (window.__mapsError === 'no_key' || window.__mapsError === 'empty_key' || window.__mapsError === 'fetch_error') {
        console.warn('⚠️ AddressAutocomplete: Maps API unavailable:', window.__mapsError);
        setApiStatus('unavailable');
        return;
      }

      // Check if already loaded
      if (window.googlePlacesAPIStatus === 'ready' && window.google?.maps?.places) {
        console.log('✅ AddressAutocomplete: Maps API already ready');
        setApiStatus('ready');
        return;
      }

      // Wait for the loading promise
      if (window.googleMapsReadyPromise) {
        try {
          console.log('⏳ AddressAutocomplete: Waiting for Maps API promise...');
          await window.googleMapsReadyPromise;
          
          // Double-check everything is available
          if (window.google?.maps?.places && window.google?.maps?.Geocoder) {
            console.log('✅ AddressAutocomplete: Maps API ready after promise');
            setApiStatus('ready');
          } else {
            console.error('❌ AddressAutocomplete: Promise resolved but components missing');
            console.log('📊 Component check:', {
              google: !!window.google,
              maps: !!window.google?.maps,
              places: !!window.google?.maps?.places,
              Geocoder: !!window.google?.maps?.Geocoder
            });
            setApiStatus('error');
          }
        } catch (error) {
          console.error('❌ AddressAutocomplete: Maps promise rejected:', error.message);
          setApiStatus(window.__mapsError ? 'error' : 'unavailable');
        }
      } else if (window.googlePlacesAPIStatus === 'unavailable') {
        console.warn('⚠️ AddressAutocomplete: API status unavailable');
        setApiStatus('unavailable');
      } else if (window.googlePlacesAPIStatus === 'error') {
        console.error('❌ AddressAutocomplete: API status error');
        setApiStatus('error');
      } else {
        // Still loading, check again
        console.log('⏳ AddressAutocomplete: Still loading, checking again in 500ms...');
        setTimeout(checkAPIStatus, 500);
      }
    };

    checkAPIStatus();
  }, []);

  // Initialize autocomplete when API is ready
  useEffect(() => {
    if (apiStatus !== 'ready' || !inputRef.current || autocomplete) return;

    try {
      console.log('🔧 Initializing Google Places Autocomplete...');
      const autocompleteInstance = new window.google.maps.places.Autocomplete(inputRef.current, {
        componentRestrictions: { country: 'au' },
        fields: ['formatted_address', 'address_components', 'geometry'],
        types: ['address']
      });

      autocompleteInstance.addListener('place_changed', () => {
        const place = autocompleteInstance.getPlace();
        console.log('📍 Place selected:', place.formatted_address);
        
        if (place.formatted_address) {
          onChange(place.formatted_address);
          
          if (onAddressSelect) {
            onAddressSelect({
              formatted_address: place.formatted_address,
              address_components: place.address_components,
              geometry: place.geometry
            });
          }
        }
      });

      setAutocomplete(autocompleteInstance);
      console.log('✅ Autocomplete initialized successfully');
    } catch (error) {
      console.error('❌ Error initializing Google Places Autocomplete:', error);
      setApiStatus('error');
    }
  }, [apiStatus, autocomplete, onChange, onAddressSelect]);

  const handleInputChange = (e) => {
    onChange(e.target.value);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser');
      return;
    }

    setIsLoadingLocation(true);
    toast.info('📍 Requesting location...');

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;
          console.log('📍 Location:', latitude, longitude);

          // Check if Google Maps is loaded
          if (window.google?.maps?.Geocoder) {
            const geocoder = new window.google.maps.Geocoder();
            
            const result = await new Promise((resolve, reject) => {
               geocoder.geocode({ location: { lat: latitude, lng: longitude } }, (results, status) => {
                 if (status === 'OK' && results?.[0]) {
                   resolve(results[0]);
                 } else {
                   reject(new Error('Geocoder failed: ' + status));
                 }
               });
            });
            
            const formattedAddress = result.formatted_address;
            onChange(formattedAddress);
            
            if (onAddressSelect) {
               onAddressSelect({
                  formatted_address: formattedAddress,
                  address_components: result.address_components,
                  geometry: result.geometry
               });
            }
            toast.success('✓ Location found');
          } else {
            // Fallback if maps not loaded
            onChange(`${latitude}, ${longitude}`);
            toast.success('✓ Location coordinates found');
          }
        } catch (error) {
          console.error('Reverse geocoding failed', error);
          // Fallback to coordinates
          onChange(`${position.coords.latitude}, ${position.coords.longitude}`);
          toast.warning('Address lookup failed, using coordinates');
        } finally {
          setIsLoadingLocation(false);
        }
      },
      (error) => {
        console.error('Geolocation error', error);
        setIsLoadingLocation(false);
        if (error.code === 1) {
          toast.error('❌ Permission denied. Please allow location access.');
        } else if (error.code === 2) {
          toast.error('❌ Position unavailable.');
        } else if (error.code === 3) {
          toast.error('⏱️ Location timed out.');
        } else {
          toast.error('❌ Location check failed.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  };

  return (
    <div className="space-y-2">
      <div className="relative flex gap-2">
        <div className="relative flex-1">
          <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            ref={inputRef}
            type="text"
            value={value}
            onChange={handleInputChange}
            placeholder={apiStatus === 'ready' ? placeholder : "Type address manually..."}
            disabled={disabled}
            className={`pl-10 border-2 ${borderColor} ${focusBorderColor} min-h-[44px] text-base`}
            style={{ borderRadius: '12px' }}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={handleUseMyLocation}
          disabled={disabled || isLoadingLocation}
          className="border-2 border-gray-300 hover:bg-gray-50 min-h-[44px] px-3 flex-shrink-0"
          style={{ borderRadius: '12px' }}
          title="Use my current location"
        >
          {isLoadingLocation ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Navigation className="w-4 h-4" />
          )}
        </Button>
      </div>

      {/* API Status Notices */}
      {apiStatus === 'checking' && (
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <Loader2 className="w-3 h-3 animate-spin" />
          <span>Loading address autocomplete...</span>
        </div>
      )}

      {(apiStatus === 'unavailable' || apiStatus === 'error') && (
        <Alert className="border-amber-200 bg-amber-50">
          <AlertCircle className="h-4 w-4 text-amber-600" />
          <AlertDescription className="text-amber-900 text-xs leading-relaxed">
            <strong>Autocomplete unavailable — please type address manually.</strong> Location button will provide coordinates only. {apiStatus === 'error' && 'Check API key, referer restrictions, and enabled APIs in console.'}
          </AlertDescription>
        </Alert>
      )}

      {apiStatus === 'ready' && (
        <p className="text-xs text-gray-500">
          Start typing for suggestions, or use your current location
        </p>
      )}
    </div>
  );
}