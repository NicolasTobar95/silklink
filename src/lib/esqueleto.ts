// El esqueleto de carga de index.html (T-88), guardado antes de que React reemplace el contenido de #root.
// El router lo muestra mientras cargan la sesión, el grupo y el código de la primera ruta: así no hay un salto
// de esqueleto → fondo vacío → pantalla. Es HTML estático del propio index.html, sin datos.
export const ESQUELETO = document.getElementById("root")?.innerHTML ?? "";
