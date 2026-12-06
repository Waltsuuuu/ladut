export function Icon({
  name,
}: {
  name:
    | 'settings'
    | 'close'
    | 'plus'
    | 'refresh'
    | 'filter'
    | 'grip'
    | 'map'
    | 'pin'
    | 'ski'
    | 'light'
    | 'length'
    | 'chevron';
}) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'settings' && (
        <>
          <path d="m9 3-.6 2.3-2 .9-2.2-.6-2 3.4 1.6 1.7v2.6L2.2 15l2 3.4 2.2-.6 2 .9L9 21h4l.6-2.3 2-.9 2.2.6 2-3.4-1.6-1.7v-2.6L19.8 9l-2-3.4-2.2.6-2-.9L13 3Z" />
          <circle cx="11" cy="12" r="3" />
        </>
      )}
      {name === 'ski' && (
        <>
          <circle cx="14" cy="3.5" r="2" fill="currentColor" stroke="none" />
          <path d="m12 7-3 5 5 3-3 5M12 7l4 4h4M9 12l-3 7M18 10l3 10M2 21h16q3 0 4-2" />
        </>
      )}
      {name === 'light' && (
        <path d="M8 15c0-2-3-3-3-7a7 7 0 0 1 14 0c0 4-3 5-3 7ZM9 19h6m-5 3h4M9 15h6" />
      )}
      {name === 'length' && <path d="M3 12h18m-5-5 5 5-5 5M8 7l-5 5 5 5" />}
      {name === 'chevron' && <path d="m6 9 6 6 6-6" />}
      {name === 'filter' && <path d="M3 4h18l-7 8v7l-4 2v-9Z" />}
      {name === 'grip' && (
        <path
          d="M8 5h.01M16 5h.01M8 12h.01M16 12h.01M8 19h.01M16 19h.01"
          strokeWidth="3"
        />
      )}
      {name === 'close' && <path d="m6 6 12 12M6 18 18 6" />}
      {name === 'pin' && (
        <>
          <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
          <circle cx="12" cy="10" r="2.5" />
        </>
      )}
      {name === 'map' && (
        <>
          <path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Z" />
          <path d="M9 3v16M15 5v16" />
        </>
      )}
      {name === 'plus' && <path d="M12 5v14M5 12h14" />}
      {name === 'refresh' && (
        <>
          <path d="M20 7v5h-5M4 17v-5h5" />
          <path d="M6.1 7a7 7 0 0 1 11.6-1L20 9M4 15l2.3 3A7 7 0 0 0 18 17" />
        </>
      )}
    </svg>
  );
}
