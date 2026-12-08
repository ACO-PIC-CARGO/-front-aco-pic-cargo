// Recarga la página. En un módulo propio para que los tests lo simulen (con --pool=vmThreads no se puede
// reemplazar window.location).
export function recargarPagina(): void {
  window.location.reload();
}
