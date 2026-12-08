type Point = { lat: number; lng: number };

export type DirectoryLocation = Point & {
  state: string;
  label: string;
  approximate: boolean;
};

export async function resolveDirectoryLocation(
  query: string,
  state = "",
  signal?: AbortSignal,
): Promise<DirectoryLocation> {
  const response = await fetch("/api/location", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, state }),
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Location unavailable.");
  return result;
}

export function deviceDirectoryLocation(): Promise<DirectoryLocation> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(
        Error(
          "This browser does not support location access. Enter a city or ZIP instead.",
        ),
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        resolve({
          lat: coords.latitude,
          lng: coords.longitude,
          state: "",
          label: "Your current location",
          approximate: false,
        });
      },
      () =>
        reject(
          Error(
            "Location access wasn't available. Enter a city or ZIP instead.",
          ),
        ),
      { timeout: 10000, maximumAge: 120000 },
    );
  });
}
