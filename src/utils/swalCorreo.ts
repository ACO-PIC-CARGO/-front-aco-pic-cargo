import "@/styles/swal-correo.css";

// Diseño de los avisos del envío de correos (los estilos swc-* son globales: Swal se monta fuera del componente).
export const SWAL_CORREO_BASE = {
  showCloseButton: true,
  closeButtonHtml: '<i class="mdi mdi-close" aria-hidden="true"></i>',
  buttonsStyling: false,
  customClass: {
    popup: "swc-popup",
    htmlContainer: "swc-html",
    actions: "swc-acciones",
    confirmButton: "swc-btn swc-btn--primario",
    cancelButton: "swc-btn swc-btn--borde",
    closeButton: "swc-cerrar",
  },
};
export function swalCasiListo(textoBoton: string, subtitulo = "La tabla ya está copiada.") {
  return {
    ...SWAL_CORREO_BASE,
    html: `
      <span class="swc-icono" aria-hidden="true"><i class="mdi mdi-information-variant"></i></span>
      <h2 class="swc-titulo">¡Casi listo!</h2>
      <p class="swc-texto swc-texto--sub">${subtitulo}</p>
      <div class="swc-pasos">
        <div class="swc-paso">
          <i class="mdi mdi-microsoft-outlook swc-paso__outlook" aria-hidden="true"></i>
          <strong>1. Abre Outlook</strong>
        </div>
        <i class="mdi mdi-chevron-right swc-pasos__flecha" aria-hidden="true"></i>
        <div class="swc-paso">
          <span class="swc-teclas"><kbd>Ctrl</kbd><b>+</b><kbd>V</kbd></span>
          <strong>2. Pega el contenido</strong>
          <small>(se redacta automáticamente)</small>
        </div>
      </div>
    `,
    confirmButtonText: `<i class="mdi mdi-microsoft-outlook" aria-hidden="true"></i><span class="swc-btn__sep"></span><span>${textoBoton}</span>`,
  };
}
