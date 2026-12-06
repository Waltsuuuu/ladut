import { useEffect, useRef, useState } from 'react';
import { defaultView, parseFavouriteView } from './ordering';
import type { FavouriteView, UserLocation } from './ordering';

function load(owner: string | null) {
  try {
    return {
      owner,
      view: parseFavouriteView(
        owner ? localStorage.getItem(`antin-ladut.view.v1.${owner}`) : null,
      ),
      warning: '',
    };
  } catch {
    return {
      owner,
      view: { ...defaultView },
      warning: 'Näyttövalintoja ei voitu lukea tässä selaimessa.',
    };
  }
}

export function useFavouriteView(owner: string | null) {
  const [state, setState] = useState(() => load(owner));
  useEffect(() => setState(load(owner)), [owner]);
  const current =
    state.owner === owner ? state : { owner, view: defaultView, warning: '' };
  function save(view: FavouriteView) {
    let warning = '';
    try {
      if (owner)
        localStorage.setItem(
          `antin-ladut.view.v1.${owner}`,
          JSON.stringify(view),
        );
    } catch {
      warning = 'Näyttövalinta säilyy vain tämän sivun ollessa auki.';
    }
    setState({ owner, view, warning });
  }
  return { ...current, save };
}

export function useFavouriteLocation(owner: string | null) {
  const [state, setState] = useState<{
    location: UserLocation | null;
    pending: boolean;
    error: string;
  }>({ location: null, pending: false, error: '' });
  const generation = useRef(0);
  useEffect(() => {
    ++generation.current;
    setState({ location: null, pending: false, error: '' });
    return () => {
      ++generation.current;
    };
  }, [owner]);
  function request() {
    if (!owner) return;
    const token = ++generation.current;
    if (!navigator.geolocation) {
      setState({
        location: null,
        pending: false,
        error: 'Selain ei tue sijaintia. Näytetään oma järjestys.',
      });
      return;
    }
    setState({ location: null, pending: true, error: '' });
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (generation.current !== token) return;
          const { latitude, longitude, accuracy } = position.coords;
          if (
            ![latitude, longitude, accuracy, position.timestamp].every(
              Number.isFinite,
            ) ||
            Math.abs(latitude) > 90 ||
            Math.abs(longitude) > 180 ||
            accuracy < 0
          ) {
            setState({
              location: null,
              pending: false,
              error: 'Sijaintia ei voitu käyttää. Näytetään oma järjestys.',
            });
            return;
          }
          setState({
            location: {
              point: [latitude, longitude],
              accuracy,
              timestamp: position.timestamp,
            },
            pending: false,
            error: '',
          });
        },
        (error) => {
          if (generation.current !== token) return;
          setState({
            location: null,
            pending: false,
            error:
              error.code === 1
                ? 'Sijaintilupaa ei annettu. Näytetään oma järjestys.'
                : 'Sijaintia ei saatu. Näytetään oma järjestys.',
          });
        },
        { maximumAge: 60_000, timeout: 10_000, enableHighAccuracy: false },
      );
    } catch {
      if (generation.current === token)
        setState({
          location: null,
          pending: false,
          error: 'Sijaintia ei saatu. Näytetään oma järjestys.',
        });
    }
  }
  return {
    ...state,
    request,
    clear: () => {
      ++generation.current;
      setState({ location: null, pending: false, error: '' });
    },
  };
}
