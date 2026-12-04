import type { Pais } from "@/types/catalogos";

// Phone numbers are saved as "+86 17665472626". Older ones were saved as bare digits, with or without the
// country code; those are read with the entity's country, the same way function_telefono_internacional does.

export const digitosPrefijo = (prefijo?: string | null) => (prefijo ?? "").replace(/\D/g, "");

const conPrefijo = (paises: Pais[], codigo: string, preferido?: Pais) =>
  preferido && digitosPrefijo(preferido.phoneprefix) === codigo
    ? preferido
    : paises.find((pais) => digitosPrefijo(pais.phoneprefix) === codigo);

// The country whose code starts `digitos`, longest code first; the entity's country wins a tie (+1 is several).
function paisAlInicio(digitos: string, paises: Pais[], preferido?: Pais) {
  for (let largo = 4; largo >= 1; largo--) {
    const pais = conPrefijo(paises, digitos.slice(0, largo), preferido);
    if (pais && digitos.length > largo) return pais;
  }
  return undefined;
}

export function separarTelefono(valor: string | undefined, paises: Pais[], paisEntidad?: Pais) {
  const texto = (valor ?? "").trim();
  if (!texto) return { pais: paisEntidad, local: "" };

  if (texto.startsWith("+")) {
    const [codigo = "", ...resto] = texto.slice(1).trim().split(/\s+/);
    if (resto.length) {
      const pais = conPrefijo(paises, digitosPrefijo(codigo), paisEntidad);
      if (pais) return { pais, local: resto.join("").replace(/\D/g, "") };
    }
    const digitos = texto.replace(/\D/g, "");
    const pais = paisAlInicio(digitos, paises, paisEntidad);
    return pais
      ? { pais, local: digitos.slice(digitosPrefijo(pais.phoneprefix).length) }
      : { pais: undefined, local: digitos };
  }

  const digitos = texto.replace(/\D/g, "");
  const codigo = digitosPrefijo(paisEntidad?.phoneprefix);
  const yaTieneCodigo = codigo && digitos.startsWith(codigo) && digitos.length >= codigo.length + 8;
  return { pais: paisEntidad, local: (yaTieneCodigo ? digitos.slice(codigo.length) : digitos).replace(/^0+/, "") };
}
