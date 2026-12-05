export type LookupResult = {
  dniRuc: string;
  taxpayerType: "NATURAL" | "JURIDICAL";
  fullName: string;
  address?: string;
  ubigeo?: string;
};

type CacheEntry = { value: LookupResult | null; expires: number };
const cache = new Map<string, CacheEntry>();
const CACHE_TTL = 10 * 60 * 1000;

export async function lookupTaxpayer(dniRuc: string): Promise<LookupResult | null> {
  const taxpayerType = dniRuc.length === 8 ? "NATURAL" : "JURIDICAL";

  // Mock mode for dev without credits
  if (process.env.RENIEC_MOCK === "true") {
    const mockNames: Record<string, string> = {
      "12345678": "MARIA GARCIA LOPEZ",
      "87654321": "JUAN PEREZ QUISPE",
      "20123456789": "EMPRESA DEMO S.A.C.",
    };
    return {
      dniRuc,
      taxpayerType,
      fullName: mockNames[dniRuc] || (taxpayerType === "NATURAL" ? "CONTRIBUYENTE DEMO" : "EMPRESA DEMO S.A.C."),
      address: "AV. EJEMPLO 123, LIMA",
      ubigeo: "150101",
    };
  }

  const apiKey = process.env.DECOLECTA_API_KEY;
  const baseUrl = process.env.DECOLECTA_API_URL || "https://api.decolecta.com";
  if (!apiKey) return null;

  const cached = cache.get(dniRuc);
  if (cached && cached.expires > Date.now()) return cached.value;

  try {
    let url = "";
    if (taxpayerType === "NATURAL") {
      url = `${baseUrl}/v1/reniec/dni?numero=${dniRuc}`;
    } else {
      url = `${baseUrl}/v1/sunat/ruc?numero=${dniRuc}`;
    }

    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      cache: "no-store",
    });

    if (!res.ok) {
      cache.set(dniRuc, { value: null, expires: Date.now() + CACHE_TTL });
      return null;
    }

    const data = await res.json();

    let fullName = "";
    let address: string | undefined;
    let ubigeo: string | undefined;

    if (taxpayerType === "NATURAL") {
      fullName = data.full_name || [data.first_last_name, data.second_last_name, data.first_name].filter(Boolean).join(" ");
      address = undefined;
      ubigeo = undefined;
    } else {
      fullName = data.razon_social || "";
      address = data.direccion || [data.via_tipo, data.via_nombre, data.numero, data.distrito, data.provincia, data.departamento].filter(Boolean).join(" ");
      ubigeo = data.ubigeo || undefined;
    }

    if (!fullName) {
      cache.set(dniRuc, { value: null, expires: Date.now() + CACHE_TTL });
      return null;
    }

    const result: LookupResult = {
      dniRuc,
      taxpayerType,
      fullName: fullName.toUpperCase(),
      address,
      ubigeo,
    };

    cache.set(dniRuc, { value: result, expires: Date.now() + CACHE_TTL });
    return result;
  } catch {
    return null;
  }
}
